import sqlite3
import os
from flask import Flask, jsonify, render_template, request, g
from datetime import datetime

app = Flask(__name__)
app.config['DATABASE'] = os.path.join(app.root_path, 'devsignal.db')

def get_db():
    if 'db' not in g:
        g.db = sqlite3.connect(app.config['DATABASE'])
        g.db.row_factory = sqlite3.Row
    return g.db

@app.teardown_appcontext
def close_db(exception):
    db = g.pop('db', None)
    if db is not None:
        db.close()

def init_db():
    db = get_db()
    db.executescript('''
        CREATE TABLE IF NOT EXISTS points (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            lat REAL NOT NULL,
            lng REAL NOT NULL,
            name TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'unknown',
            signal_strength INTEGER NOT NULL DEFAULT -70,
            description TEXT DEFAULT '',
            timestamp TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_points_category ON points(category);
    ''')
    # Seed data if table is empty
    cur = db.execute('SELECT COUNT(*) FROM points')
    if cur.fetchone()[0] == 0:
        seed_data = [
            (42.3501, -71.1055, 'Stata Center (Building 32)', 'building', -45, 'Strong signal near the lobby and 2nd floor open area'),
            (42.3591, -71.0929, 'Hayden Library', 'building', -62, 'Good signal, some dead spots in the basement stacks'),
            (42.3581, -71.0956, 'Kresge Auditorium', 'building', -78, 'Weak signal during performances; edge-of-coverage'),
            (42.3617, -71.0873, 'Killian Court', 'outdoor', -55, 'Open area, generally strong near building edges'),
            (42.3564, -71.0987, 'Student Center (W20)', 'building', -50, 'Reliable connection in food court'),
            (42.3635, -71.0790, 'Stata Center Roof Deck', 'outdoor', -70, 'Dead zone flag — barely usable, reported by 12 students'),
            (42.3532, -71.1077, 'East Campus Dormitory', 'building', -40, 'Best signal on campus — right next to AP'),
            (42.3667, -71.0855, 'MIT Tennis Courts', 'outdoor', -85, 'Dead zone — almost no signal, please investigate'),
            (42.3508, -71.1027, 'Building E17 (CSAIL)', 'building', -52, 'Good signal in labs, weak in hallways'),
            (42.3588, -71.0992, 'Lobby 7 (77 Mass Ave)', 'building', -48, 'Strong hotspot near the information desk'),
        ]
        db.executemany(
            'INSERT INTO points (lat, lng, name, category, signal_strength, description) VALUES (?,?,?,?,?,?)',
            seed_data
        )
        db.commit()

@app.before_request
def ensure_db():
    init_db()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/points')
def get_points():
    db = get_db()
    category = request.args.get('category')
    min_signal = request.args.get('min_signal', type=int, default=-100)
    max_signal = request.args.get('max_signal', type=int, default=0)
    
    query = 'SELECT * FROM points WHERE signal_strength >= ? AND signal_strength <= ?'
    params = [min_signal, max_signal]
    
    if category and category != 'all':
        query += ' AND category = ?'
        params.append(category)
    
    query += ' ORDER BY signal_strength DESC'
    cur = db.execute(query, params)
    rows = [dict(row) for row in cur.fetchall()]
    return jsonify(rows)

@app.route('/api/points', methods=['POST'])
def add_point():
    data = request.get_json()
    if not data:
        return jsonify({'error': 'No data provided'}), 400
    lat = data.get('lat')
    lng = data.get('lng')
    name = data.get('name', 'Unnamed Location')
    category = data.get('category', 'unknown')
    signal_strength = data.get('signal_strength', -70)
    description = data.get('description', '')
    
    if not lat or not lng:
        return jsonify({'error': 'Latitude and longitude required'}), 400
    
    db = get_db()
    db.execute(
        'INSERT INTO points (lat, lng, name, category, signal_strength, description) VALUES (?,?,?,?,?,?)',
        (lat, lng, name, category, signal_strength, description)
    )
    db.commit()
    return jsonify({'status': 'ok'}), 201

@app.route('/api/stats')
def get_stats():
    db = get_db()
    cur = db.execute('''
        SELECT 
            COUNT(*) as total,
            AVG(signal_strength) as avg_signal,
            MIN(signal_strength) as worst_signal,
            MAX(signal_strength) as best_signal
        FROM points
    ''')
    stats = dict(cur.fetchone())
    cur2 = db.execute('SELECT category, COUNT(*) as count FROM points GROUP BY category')
    stats['categories'] = [dict(r) for r in cur2.fetchall()]
    return jsonify(stats)

if __name__ == '__main__':
    app.run(debug=True)
# recheck this
# not sure why

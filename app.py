from flask import (Flask, render_template, redirect, request, flash, url_for, jsonify, session, abort, send_from_directory)
import os, csv, io, time, sys
from PIL import Image, ImageDraw
import numpy as np
from functools import wraps 

# PyInstaller parts removed to clean up code and make easier to read

# base paths 
BASE_DIR = os.path.abspath(os.path.dirname(__file__))
TEMPLATES_DIR = os.path.join(BASE_DIR, "templates")
STATIC_DIR    = os.path.join(BASE_DIR, "static")

# runtime-writable area for generated files
APPDATA_BASE  = os.path.join(os.environ.get("LOCALAPPDATA", os.getcwd()), "MyFlaskApp")
OVERLAYS_DIR  = os.path.join(APPDATA_BASE, "overlays")
os.makedirs(OVERLAYS_DIR, exist_ok=True)

app = Flask(
    __name__,
    template_folder=TEMPLATES_DIR,
    static_folder=STATIC_DIR,
)
app.secret_key = 'secret_key'  

# serve runtime overlays
@app.route("/runtime/overlays/<path:filename>")
def runtime_overlay(filename):
    return send_from_directory(OVERLAYS_DIR, filename)

# configuration 
TEST_MODES      = {'osteon1', 'osteon2', 'osteon3'}
PRACTICE_MODES  = {'practice1', 'practice2', 'practice3'}
PASS_THRESHOLD  = 80.0

# decorators
def test_passed_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        passed = set(session.get('passed_tests', []))
        if not session.get('unlocked') and passed < TEST_MODES:
            flash(f'You must pass all 3 osteon tests (≥{PASS_THRESHOLD}%) to proceed.')
            return redirect(url_for('test_intro'))
        return f(*args, **kwargs)
    return decorated

def unlocked_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if not session.get('unlocked'):
            return redirect(url_for('unlock'))
        return f(*args, **kwargs)
    return decorated

# routes
@app.route('/')
def home():
    return render_template('home.html')

@app.route('/training')
def training():
    return render_template('training.html')

@app.route('/test_intro')
def test_intro():
    return render_template('test_intro.html')

@app.route('/unlock', methods=['GET','POST'])
def unlock():
    if request.method == 'POST':
        if request.form.get('password') == 'osteon':
            session['unlocked'] = True
            flash('Unlocked! You can now annotate.')
            return redirect(url_for('annotate'))
        else:
            flash('Wrong password, try again.')
    return render_template('unlock.html')

@app.route('/annotate')
@test_passed_required
def annotate():
    # full VIA annotation interface
    return render_template('annotate.html', mode='annotate', image='')

@app.route('/test')
def test():
    mode = request.args.get('mode')
    image_map = {
      'practice1':     'circle1.jpg',
      'practice2':     'circle2.jpg',
      'practice3':     'test_image.jpg',
      'osteon1':       'osteon1.jpg',
      'osteon2':       'osteon2.jpg',
      'osteon3':       'osteon3.jpg',
    }
    if mode not in image_map:
        abort(404)
    image = image_map[mode]
    return render_template('test_via.html', mode=mode, image=image)

@app.route('/submit_annotations', methods=['POST'])
def submit_annotations():
    data = request.get_json()
    if not data or any(k not in data for k in ('csv','time','mode','image')):
        return jsonify({'error':'Missing CSV, time, mode or image'}), 400

    csv_text   = data['csv']
    time_taken = data['time']
    mode       = data['mode']
    image_name = data['image']

    expert_map = {
        'practice1': 'expert_circle1.png',
        'practice2': 'expert_circle2.png',
        'practice3': 'expert_test.jpg',
        'osteon1':   'expert_osteon1.png',
        'osteon2':   'expert_osteon2.jpg',
        'osteon3':   'expert_osteon3.jpg',
    }
    expert_fname     = expert_map.get(mode)
    
    expert_mask_path = os.path.join(app.static_folder, 'expert_masks', expert_fname)
    test_img_path    = os.path.join(app.static_folder, 'test_images', image_name)

    # load test image to get dimensions
    try:
        with Image.open(test_img_path) as img:
            W, H = img.size
    except FileNotFoundError:
        return jsonify({'error': f'Test image not found: {image_name}'}), 404

    # parse VIA CSV 
    user_json = {'metadata':{}}
    reader    = csv.reader(io.StringIO(csv_text))
    rid       = 0
    for row in reader:
        if len(row)<6 or row[0].startswith('#'):
            continue
        try:
            shape = eval(row[4])            
            if int(shape[0])!=6:            
                continue
            coords = shape[1:]
            xs, ys = coords[::2], coords[1::2]
            if len(xs)<3: continue
            user_json['metadata'][f'reg_{rid}'] = {
              'av':{
                'type':'polygon',
                'all_points_x': xs,
                'all_points_y': ys
              }
            }
            rid += 1
        except Exception:
            continue

    if not user_json['metadata']:
        return jsonify({'error':'No valid polygon annotations'}), 400

    # generate mask
    def gen_mask(via_data, w, h):
        m = Image.new('1',(w,h))
        draw = ImageDraw.Draw(m)
        for r in via_data['metadata'].values():
            pts = list(zip(r['av']['all_points_x'], r['av']['all_points_y']))
            draw.polygon(pts, fill=1)
        return np.array(m)

    # user mask
    try:
        user_mask = gen_mask(user_json, W, H)
    except Exception as e:
        return jsonify({'error':f'Error generating mask: {e}'}),500

    # expert mask 
    try:
        eimg = Image.open(expert_mask_path).convert('L')
    except FileNotFoundError:
        return jsonify({'error':f'Expert mask not found: {expert_fname}'}), 404
    if eimg.size!=(W,H):
        eimg = eimg.resize((W,H),Image.NEAREST)
    expert_mask = np.array(eimg)>0

    # IoU & Dice
    I = np.logical_and(user_mask,expert_mask).sum()
    U = np.logical_or (user_mask,expert_mask).sum()
    iou = I/U if U>0 else 0.0
    dice = (2 * I) / (user_mask.sum() + expert_mask.sum()) if (user_mask.sum() + expert_mask.sum()) > 0 else 1.0
    acc = round(iou*100,2)

    # build overlay (write to writable %LOCALAPPDATA%)
    h_arr,w_arr = expert_mask.shape
    overlay = np.zeros((h_arr,w_arr,3),dtype=np.uint8)
    overlay[np.logical_and(user_mask, expert_mask)]    = (0,255,0)
    overlay[np.logical_and(user_mask, ~expert_mask)]   = (255,0,0)
    overlay[np.logical_and(~user_mask, expert_mask)]   = (0,0,255)
    ov = Image.fromarray(overlay)
    fname = f'{mode}_{int(time.time())}_overlay.png'
    ov.save(os.path.join(OVERLAYS_DIR, fname))
    overlay_url = url_for('runtime_overlay', filename=fname)

    # record pass only for official TEST_MODES 
    passed = set(session.get('passed_tests', []))
    if mode in TEST_MODES and acc>=PASS_THRESHOLD:
        passed.add(mode)
        session['passed_tests'] = list(passed)

    # mark fully passed when all TEST_MODES are in passed_tests
    session['passed_test'] = (passed >= TEST_MODES)

    return jsonify({
        'accuracy':    acc,
        'dice':        round(dice, 4),
        'time':        float(time_taken),
        'overlay_url': overlay_url,
        'passed_tests': list(passed),
        'remaining':   max(0, len(TEST_MODES - passed))
    })

if __name__ == '__main__':
    app.run(debug=True)

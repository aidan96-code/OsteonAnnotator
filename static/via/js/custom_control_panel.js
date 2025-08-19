// static/via/js/custom_control_panel.js

_via_control_panel.prototype._init = function() {
  // clear out the default controls
  this.c.innerHTML = '';
  _via_event.call(this);   // re‑hook VIA event system

  // logo 
  const logo = document.createElement('div');
  logo.className = 'logo';
  logo.innerHTML = '<a href="https://www.robots.ox.ac.uk/~vgg/software/via/" target="_blank">VIA</a>';
  this.c.appendChild(logo);

  // spacer helper
  const makeSpacer = () => {
    const sp = document.createElement('div');
    sp.className = 'spacer';
    return sp;
  };

  // view navigation
  const prev = _via_util_get_svg_button('micon_navigate_prev','Previous Image');
  prev.onclick = this.via.vm._on_prev_view.bind(this.via.vm);
  this.c.appendChild(prev);

  const next = _via_util_get_svg_button('micon_navigate_next','Next Image');
  next.onclick = this.via.vm._on_next_view.bind(this.via.vm);
  this.c.appendChild(next);

  this.c.appendChild(makeSpacer());

  // polyline only
  const polyline = _via_util_get_svg_button('shape_polyline','Draw Polyline');
  polyline.addEventListener('click', () => {
    this.emit_event('region_shape', { shape: 'POLYLINE' });
  });
  this.c.appendChild(polyline);

  this.c.appendChild(makeSpacer());

    // insert “Add Files” button 
  const loadImg = _via_util_get_svg_button(
    'micon_open',   
    'Add Files'
  );
  loadImg.addEventListener('click', () => {
    this.via.vm._on_add_media_local();
  });
  this.c.appendChild(loadImg);

  this.c.appendChild(makeSpacer());

  // attribute editor toggle
  const editorBtn = _via_util_get_svg_button('micon_insertcomment','Show/Hide Attribute Editor');
  editorBtn.addEventListener('click', () => {
    this.emit_event('editor_toggle', {});
  });
  this.c.appendChild(editorBtn);

  this.c.appendChild(makeSpacer());

  // import/export annotations
  const ie = _via_util_get_svg_button('micon_import_export','Import/Export Annotations');
  ie.addEventListener('click', () => {
    _via_util_page_show('page_import_export', {
      'via_page_button_import':  this._page_on_action_import.bind(this),
      'via_page_button_export':  this._page_on_action_export.bind(this)
    });
  });
  this.c.appendChild(ie);

  this.c.appendChild(makeSpacer());

  // save project
  const save = _via_util_get_svg_button('micon_save','Save Project');
  save.addEventListener('click', () => {
    this.via.d.project_save();
  });
  this.c.appendChild(save);
};

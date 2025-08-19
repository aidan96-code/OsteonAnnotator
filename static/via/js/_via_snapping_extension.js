/* via_snapping_extension.js */
console.log("via_snapping_extension.js loaded");
// config stuff for snapping and jumping
if (!window._VIA_CONFIG) window._VIA_CONFIG = {};
if (!_VIA_CONFIG.ui) _VIA_CONFIG.ui = {};
if (!_VIA_CONFIG.ui.snap_threshold) {
    _VIA_CONFIG.ui.snap_threshold = 5;
    console.log("Setting default snap threshold: 5px");
}
if (typeof _VIA_CONFIG.ui.snappingEnabled === "undefined") {
    _VIA_CONFIG.ui.snappingEnabled = true;
    console.log("Setting default snappingEnabled: true");
}
if (typeof _VIA_CONFIG.ui.jumpingEnabled === "undefined") {
    _VIA_CONFIG.ui.jumpingEnabled = false;
    console.log("Setting default jumpingEnabled: false");
}
// storing global stuff
var originalInit = _via_file_annotator.prototype._init;
_via_file_annotator.prototype._init = function () {
    console.log("Overridden _via_file_annotator._init called");
    originalInit.call(this);
    if (typeof this.d.store.config.ui.snap_threshold === "undefined") {
        this.d.store.config.ui.snap_threshold = 5;
        console.log("snap_threshold not found; setting to 5px");
    }
    this.conf.SNAP_THRESHOLD = this.d.store.config.ui.snap_threshold;
    console.log("Snap threshold set to: " + this.conf.SNAP_THRESHOLD);
    if (typeof this.d.store.config.ui.snappingEnabled === "undefined") {
        this.d.store.config.ui.snappingEnabled = true;
        console.log("snappingEnabled not found; setting to true");
    }
    this.conf.snappingEnabled = this.d.store.config.ui.snappingEnabled;
    console.log("Snapping enabled: " + this.conf.snappingEnabled);
    if (typeof this.d.store.config.ui.jumpingEnabled === "undefined") {
        this.d.store.config.ui.jumpingEnabled = false;
        console.log("jumpingEnabled not found; setting to false");
    }
    this.conf.jumpingEnabled = this.d.store.config.ui.jumpingEnabled;
    console.log("Jumping enabled: " + this.conf.jumpingEnabled);
    this.jumpMode = false;
    this.jump = { start: null, end: null, candidates: [], selectedCandidate: 0 };
};
// snap-to-edge logic
_via_file_annotator.prototype.snapToEdges = function (pointX, pointY) {
    if (!this.conf.snappingEnabled) return null;
    console.log("snapToEdges called at: (" + pointX + ", " + pointY + ")");
    var minDistance = Infinity;
    var bestSnap = null;
    for (var regionId in this.creg) {
        var regionShape = this.creg[regionId];
        var coordCount = regionShape.length;
        for (var idx = 1; idx < coordCount - 1; idx += 2) {
            var xStart = regionShape[idx], yStart = regionShape[idx + 1];
            var xEnd, yEnd;
            if (idx + 2 < coordCount) {
                xEnd = regionShape[idx + 2];
                yEnd = regionShape[idx + 3];
            } else if (regionShape[0] === _VIA_RSHAPE.POLYGON) {
                xEnd = regionShape[1];
                yEnd = regionShape[2];
            } else {
                continue;
            }
            var deltaX = xEnd - xStart, deltaY = yEnd - yStart;
            var segmentLen = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
            if (segmentLen === 0) {
                console.log("Polygon " + regionId + ": degenerate edge, skipping.");
                continue;
            }
            var tRaw = ((pointX - xStart) * deltaX + (pointY - yStart) * deltaY) /
                (deltaX * deltaX + deltaY * deltaY);
            var tClamped = Math.max(0, Math.min(1, tRaw));
            var projX = xStart + tClamped * deltaX;
            var projY = yStart + tClamped * deltaY;
            var distance;
            if (tRaw < 0) {
                distance = Math.hypot(pointX - xStart, pointY - yStart);
            } else if (tRaw > 1) {
                distance = Math.hypot(pointX - xEnd, pointY - yEnd);
            } else {
                distance = Math.abs(
                    deltaY * pointX -
                    deltaX * pointY +
                    xEnd * yStart -
                    yEnd * xStart
                ) / segmentLen;
            }
            console.log(
                "Polygon " + regionId +
                ": edge (" + xStart + "," + yStart + ")-(" + xEnd + "," + yEnd + ")" +
                " d=" + distance.toFixed(2) +
                ", tRaw=" + tRaw.toFixed(2) +
                ", tClamped=" + tClamped.toFixed(2) +
                ", proj=(" + projX.toFixed(2) + "," + projY.toFixed(2) + ")"
            );
            if (distance < minDistance && distance <= this.conf.SNAP_THRESHOLD) {
                minDistance = distance;
                bestSnap = { x: projX, y: projY };
                console.log("Polygon " + regionId + ": new best snap d=" + distance.toFixed(2));
            }
        }
    }
    if (bestSnap) {
        console.log(
            "snapToEdges => (" + bestSnap.x + ", " + bestSnap.y + ")" +
            " with d=" + minDistance.toFixed(2)
        );
    } else {
        console.log("snapToEdges: no snap within " + this.conf.SNAP_THRESHOLD);
    }
    return bestSnap;
};
/* find polygon-edge for jump start/end */
_via_file_annotator.prototype._find_polygon_for_jump = function (pointX, pointY) {
    var edgeSnap = this.snapToEdges(pointX, pointY);
    if (!edgeSnap) return null;
    for (var regionId in this.creg) {
        var regionShape = this.creg[regionId];
        var coordCount = regionShape.length;
        for (var idx = 1; idx < coordCount - 1; idx += 2) {
            var xStart = regionShape[idx], yStart = regionShape[idx + 1];
            var xEnd, yEnd;
            if (idx + 2 < coordCount) {
                xEnd = regionShape[idx + 2];
                yEnd = regionShape[idx + 3];
            } else if (regionShape[0] === _VIA_RSHAPE.POLYGON) {
                xEnd = regionShape[1];
                yEnd = regionShape[2];
            } else {
                continue;
            }
            var deltaX = xEnd - xStart, deltaY = yEnd - yStart;
            var tRaw = ((pointX - xStart) * deltaX + (pointY - yStart) * deltaY) /
                (deltaX * deltaX + deltaY * deltaY);
            var tClamped = Math.max(0, Math.min(1, tRaw));
            var projX = xStart + tClamped * deltaX;
            var projY = yStart + tClamped * deltaY;
            var distance = Math.hypot(pointX - projX, pointY - projY);
            if (distance < this.conf.SNAP_THRESHOLD) {
                return { mid: regionId, point: { x: projX, y: projY } };
            }
        }
    }
    return null;
};
// compute two jump-path candidates around the polygon
_via_file_annotator.prototype._compute_jump_candidates = function (regionShape, startPoint, endPoint) {
    const vertices = [];
    for (let idx = 1; idx < regionShape.length; idx += 2) {
        vertices.push({ x: regionShape[idx], y: regionShape[idx + 1] });
    }
    const vertexCount = vertices.length;
    if (vertexCount < 2) return [];
    const findSegment = (pt) => {
        for (let idx = 0; idx < vertexCount; idx++) {
            let v1 = vertices[idx];
            let v2 = vertices[(idx + 1) % vertexCount];
            let dx = v2.x - v1.x, dy = v2.y - v1.y;
            let segLenSq = dx * dx + dy * dy;
            if (!segLenSq) continue;
            let t = ((pt.x - v1.x) * dx + (pt.y - v1.y) * dy) / segLenSq;
            if (t >= 0 && t <= 1) {
                let projX = v1.x + t * dx;
                let projY = v1.y + t * dy;
                if (Math.hypot(pt.x - projX, pt.y - projY) < this.conf.SNAP_THRESHOLD) {
                    return { index: idx, t: t };
                }
            }
        }
        return null;
    };
    const startSeg = findSegment(startPoint);
    const endSeg = findSegment(endPoint);
    if (!startSeg || !endSeg) return [];
    const segPoint = (idx, t) => {
        let v1 = vertices[idx];
        let v2 = vertices[(idx + 1) % vertexCount];
        return { x: v1.x + t * (v2.x - v1.x), y: v1.y + t * (v2.y - v1.y) };
    };
    function buildForward(sSeg, eSeg) {
        let path = [startPoint.x, startPoint.y];
        let curIdx = sSeg.index, curT = sSeg.t;
        while (true) {
            if (curIdx === eSeg.index) {
                if (eSeg.t > curT) {
                    let p = segPoint(curIdx, eSeg.t);
                    path.push(p.x, p.y);
                }
                break;
            }
            if (curT < 1) {
                let next = vertices[(curIdx + 1) % vertexCount];
                path.push(next.x, next.y);
            }
            curIdx = (curIdx + 1) % vertexCount;
            curT = 0;
            if (path.length > 2 * (vertexCount + 5)) break;
        }
        path[path.length - 2] = endPoint.x;
        path[path.length - 1] = endPoint.y;
        return path;
    }
    function buildBackward(sSeg, eSeg) {
        let path = [startPoint.x, startPoint.y];
        let curIdx = sSeg.index, curT = sSeg.t;
        while (true) {
            if (curIdx === eSeg.index) {
                if (eSeg.t < curT) {
                    let p = segPoint(curIdx, eSeg.t);
                    path.push(p.x, p.y);
                }
                break;
            }
            if (curT > 0) {
                let v = vertices[curIdx];
                path.push(v.x, v.y);
            }
            curIdx = (curIdx - 1 + vertexCount) % vertexCount;
            curT = 1;
            if (path.length > 2 * (vertexCount + 5)) break;
        }
        path[path.length - 2] = endPoint.x;
        path[path.length - 1] = endPoint.y;
        return path;
    }
    return [buildForward(startSeg, endSeg), buildBackward(startSeg, endSeg)];
};
// confirm a chosen jump path
_via_file_annotator.prototype.confirmJumpCandidate = function () {
    if (!this.jump.candidates || !this.jump.candidates.length) return;
    var chosenPath = this.jump.candidates[this.jump.selectedCandidate];
    if (this.user_input_pts.length >= 2) {
        this.user_input_pts.splice(this.user_input_pts.length - 2, 2);
    }
    if (
        chosenPath.length >= 2 &&
        Math.abs(chosenPath[0] - this.jump.start.x) < 0.1 &&
        Math.abs(chosenPath[1] - this.jump.start.y) < 0.1
    ) {
        this.user_input_pts = this.user_input_pts.concat(chosenPath.slice(2));
    } else {
        this.user_input_pts = this.user_input_pts.concat(chosenPath);
    }
    _via_util_msg_show("Jump confirmed; continuing drawing from jump end.");
    console.log("Jump confirmed with candidate index " + this.jump.selectedCandidate);
    this._tmpreg_clear();
    this._draw(this.temprctx, [this.va.region_draw_shape].concat(this.user_input_pts));
    this.jumpMode = false;
    this.jump = { start: null, end: null, candidates: [], selectedCandidate: 0 };
    this._state_set(_VIA_RINPUT_STATE.REGION_DRAW_NCLICK_ONGOING);
};
// cancel jump
_via_file_annotator.prototype.cancelJumpCandidate = function () {
    _via_util_msg_show("Jump cancelled");
    console.log("Jump cancelled");
    this._tmpreg_clear();
    this.jumpMode = false;
    this.jump = { start: null, end: null, candidates: [], selectedCandidate: 0 };
    this._state_set(_VIA_RINPUT_STATE.IDLE);
};
// mouse-up handler
var originalMouseUpHandler = _via_file_annotator.prototype._rinput_mouseup_handler;
_via_file_annotator.prototype._rinput_mouseup_handler = function (event) {
    event.stopPropagation();
    var clickX = event.offsetX, clickY = event.offsetY;
    console.log(
        "Custom _rinput_mouseup_handler at (" +
        clickX + ", " + clickY + ") state " +
        this._state_id2str(this.state_id)
    );
    if (this.conf.jumpingEnabled && this.jumpMode) {
        var edgeSnap = this.snapToEdges(clickX, clickY);
        if (edgeSnap) {
            clickX = edgeSnap.x;
            clickY = edgeSnap.y;
            _via_util_msg_show("Snapped to boundary (jump)");
            console.log("Jump click snapped to (" + clickX + ", " + clickY + ")");
        }
        // set start
        if (!this.jump.start) {
            var polyInfo = this._find_polygon_for_jump(clickX, clickY);
            if (!polyInfo) {
                _via_util_msg_show("No polygon found at jump start. Jump cancelled.");
                this.jumpMode = false;
            } else {
                this.jump.start = { x: clickX, y: clickY, point: polyInfo.point, mid: polyInfo.mid };
                _via_util_msg_show("Jump start set. Now click same edge to set jump end.");
                console.log("Jump start at (" + clickX + "," + clickY + "), poly " + this.jump.start.mid);
            }
            return;
        }
        // set end & compute
        if (!this.jump.end) {
            var polyInfo = this._find_polygon_for_jump(clickX, clickY);
            if (!polyInfo || polyInfo.mid !== this.jump.start.mid) {
                _via_util_msg_show("Jump end must be on same polygon. Try again.");
                return;
            }
            this.jump.end = { x: clickX, y: clickY, point: polyInfo.point };
            console.log("Jump end set at (" + clickX + ", " + clickY + ")");
            var regionShape = this.creg[this.jump.start.mid];
            this.jump.candidates = this._compute_jump_candidates(regionShape, this.jump.start, this.jump.end);
            if (!this.jump.candidates.length) {
                this.cancelJumpCandidate();
                return;
            }
            this.jump.selectedCandidate = 0;
            this._tmpreg_clear();
            this.jump.candidates.forEach((path, idx) => {
                var color = (idx === this.jump.selectedCandidate) ? "green" : "red";
                this._draw(this.temprctx, [this.va.region_draw_shape].concat(path), false, color);
            });
            _via_util_msg_show("Use ←/→ to cycle, J to confirm, Esc to cancel.");
            return;
        }
        return;
    }
    // region-draw snapping
    if (this.state_id === _VIA_RINPUT_STATE.REGION_DRAW_ONGOING) {
        var edgeSnap = this.snapToEdges(clickX, clickY);
        if (edgeSnap) {
            clickX = edgeSnap.x;
            clickY = edgeSnap.y;
            _via_util_msg_show("Snapped to boundary");
            console.log("Updating first vertex to (" + clickX + ", " + clickY + ")");
            this.user_input_pts[0] = clickX;
            this.user_input_pts[1] = clickY;
        }
        this._state_set(_VIA_RINPUT_STATE.REGION_DRAW_NCLICK_ONGOING);
        return;
    }
    if (this.state_id === _VIA_RINPUT_STATE.REGION_DRAW_NCLICK_ONGOING) {
        var edgeSnap = this.snapToEdges(clickX, clickY);
        if (edgeSnap) {
            clickX = edgeSnap.x;
            clickY = edgeSnap.y;
            _via_util_msg_show("Snapped to boundary");
            console.log("Updating last vertex to (" + clickX + ", " + clickY + ")");
            let len = this.user_input_pts.length;
            this.user_input_pts[len - 2] = clickX;
            this.user_input_pts[len - 1] = clickY;
        }
        if (this._rinput_is_near_first_user_input_point(clickX, clickY)) {
            this._rinput_region_draw_nclick_done();
            this.user_input_pts = [];
            this._tmpreg_clear();
            this._state_set(_VIA_RINPUT_STATE.IDLE);
        }
        return;
    }
    originalMouseUpHandler.call(this, event);
};
// keydown handler
var originalKeyDownHandler = _via_file_annotator.prototype._rinput_keydown_handler;
_via_file_annotator.prototype._rinput_keydown_handler = function (event) {
    if (event.key === "j" || event.key === "J") {
        if (!this.conf.jumpingEnabled) {
            _via_util_msg_show("Jumping is disabled in config");
            return;
        }
        if (!this.jumpMode) {
            this.jumpMode = true;
            this.jump = { start: null, end: null, candidates: [], selectedCandidate: 0 };
            _via_util_msg_show("Jump mode activated. Click edge to set start.");
        } else if (this.jump.start && this.jump.end && this.jump.candidates.length) {
            this.confirmJumpCandidate();
        }
        event.preventDefault();
        return;
    }
    if (this.jumpMode && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        if (this.jump.candidates && this.jump.candidates.length) {
            if (event.key === "ArrowLeft") {
                this.jump.selectedCandidate =
                    (this.jump.selectedCandidate - 1 + this.jump.candidates.length) %
                    this.jump.candidates.length;
            } else {
                this.jump.selectedCandidate =
                    (this.jump.selectedCandidate + 1) % this.jump.candidates.length;
            }
            this._tmpreg_clear();
            this.jump.candidates.forEach((path, idx) => {
                var color = (idx === this.jump.selectedCandidate) ? "green" : "red";
                this._draw(this.temprctx, [this.va.region_draw_shape].concat(path), false, color);
            });
            _via_util_msg_show("Jump candidate " + this.jump.selectedCandidate);
            event.preventDefault();
            return;
        }
    }
    if (this.jumpMode && event.key === "Enter") {
        if (!this.jump.start) {
            this.jumpMode = false;
            this.jump = { start: null, end: null, candidates: [], selectedCandidate: 0 };
        } else if (this.jump.end && this.jump.candidates.length) {
            this.confirmJumpCandidate();
        } else {
            this.cancelJumpCandidate();
        }
        event.preventDefault();
        return;
    }
    if (this.jumpMode && event.key === "Escape") {
        this.cancelJumpCandidate();
        event.preventDefault();
        return;
    }
    if (event.key === "s" || event.key === "S") {
        this.conf.snappingEnabled = !this.conf.snappingEnabled;
        _via_util_msg_show("Snapping " + (this.conf.snappingEnabled ? "enabled" : "disabled"));
        event.preventDefault();
        return;
    }
    originalKeyDownHandler.call(this, event);
};
// undo/redo stacks
(function () {
    var originalInit = _via_file_annotator.prototype._init;
    _via_file_annotator.prototype._init = function () {
        originalInit.call(this);
        this.vertexRedoStack = [];
        this.regionUndoStack = [];
        this.regionRedoStack = [];
    };
    var originalRegionDone = _via_file_annotator.prototype._rinput_region_draw_nclick_done;
    _via_file_annotator.prototype._rinput_region_draw_nclick_done = function () {
        originalRegionDone.call(this);
        var regionIds = Object.keys(this.creg);
        if (regionIds.length) {
            var lastRegionId = regionIds[regionIds.length - 1];
            this.regionUndoStack.push({
                id: lastRegionId,
                data: this.d.store.metadata[lastRegionId]
            });
            this.regionRedoStack = [];
        }
    };
    var originalUndoKeyHandler = _via_file_annotator.prototype._rinput_keydown_handler;
    _via_file_annotator.prototype._rinput_keydown_handler = function (event) {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
            if (
                this.state_id === _VIA_RINPUT_STATE.REGION_DRAW_ONGOING ||
                this.state_id === _VIA_RINPUT_STATE.REGION_DRAW_NCLICK_ONGOING
            ) {
                if (this.user_input_pts.length >= 2) {
                    var removedVertices = this.user_input_pts.splice(-2, 2);
                    this.vertexRedoStack.push(removedVertices);
                    _via_util_msg_show("Last vertex undone");
                    this._tmpreg_clear();
                    if (this.user_input_pts.length >= 2) {
                        this._tmpreg_draw_region(
                            this.va.region_draw_shape,
                            this.user_input_pts.concat([this.last_cx, this.last_cy])
                        );
                    }
                } else {
                    _via_util_msg_show("No vertex to undo");
                }
            } else {
                if (this.regionUndoStack.length) {
                    var lastRegion = this.regionUndoStack.pop();
                    delete this.d.store.annotation.regions[lastRegion.id];
                    delete this.creg[lastRegion.id];
                    this.regionRedoStack.push(lastRegion);
                    this._creg_draw_all();
                    _via_util_msg_show("Last region undone");
                } else {
                    _via_util_msg_show("No region to undo");
                }
            }
            event.preventDefault();
            return;
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'x') {
            if (
                this.state_id === _VIA_RINPUT_STATE.REGION_DRAW_ONGOING ||
                this.state_id === _VIA_RINPUT_STATE.REGION_DRAW_NCLICK_ONGOING
            ) {
                if (this.vertexRedoStack.length) {
                    var redoVertices = this.vertexRedoStack.pop();
                    this.user_input_pts = this.user_input_pts.concat(redoVertices);
                    _via_util_msg_show("Vertex redone");
                    this._tmpreg_clear();
                    this._tmpreg_draw_region(
                        this.va.region_draw_shape,
                        this.user_input_pts.concat([this.last_cx, this.last_cy])
                    );
                } else {
                    _via_util_msg_show("No vertex to redo");
                }
            } else {
                if (this.regionRedoStack.length) {
                    var redoRegion = this.regionRedoStack.pop();
                    this.d.store.annotation.regions[redoRegion.id] = redoRegion.data;
                    this.creg[redoRegion.id] = this._metadata_xy_to_creg(this.vid, redoRegion.id);
                    this.regionUndoStack.push(redoRegion);
                    this._creg_draw_all();
                    _via_util_msg_show("Region redone");
                } else {
                    _via_util_msg_show("No region to redo");
                }
            }
            event.preventDefault();
            return;
        }
        originalUndoKeyHandler.call(this, event);
    };
})();
// control panel hook
(function () {
    var originalCPInit = _via_control_panel.prototype._init;
    _via_control_panel.prototype._init = function (type) {
        originalCPInit.call(this, type);
        var settingsModal = document.createElement('div');
        settingsModal.id = 'via_settings_modal';
        Object.assign(settingsModal.style, {
            display: 'none', position: 'fixed', top: '0', left: '0',
            width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)',
            justifyContent: 'center', alignItems: 'center', display: 'flex'
        });
        var modalContent = document.createElement('div');
        Object.assign(modalContent.style, {
            background: '#fff', padding: '20px',
            borderRadius: '8px', minWidth: '300px', maxWidth: '90%'
        });
        var closeButton = document.createElement('button');
        closeButton.textContent = 'x';
        Object.assign(closeButton.style, { position: 'absolute', top: '10px', right: '10px' });
        closeButton.addEventListener('click', () => { settingsModal.style.display = 'none'; });
        modalContent.appendChild(closeButton);
        function addControl(labelText, control) {
            var label = document.createElement('label');
            label.textContent = labelText;
            modalContent.appendChild(label);
            modalContent.appendChild(control);
            modalContent.appendChild(document.createElement('br'));
        }
        var thresholdSlider = document.createElement('input');
        thresholdSlider.type = 'range'; thresholdSlider.min = 1; thresholdSlider.max = 20;
        thresholdSlider.value = this.via.d.store.config.ui.snap_threshold;
        thresholdSlider.addEventListener('input', (e) => {
            var v = +e.target.value;
            this.via.d.store.config.ui.snap_threshold = v;
            _via_util_msg_show('Snap Threshold: ' + v + 'px');
        });
        addControl('Snap Threshold (px): ', thresholdSlider);
        var snapCheckbox = document.createElement('input');
        snapCheckbox.type = 'checkbox';
        snapCheckbox.checked = this.via.d.store.config.ui.snappingEnabled;
        snapCheckbox.addEventListener('change', (e) => {
            this.via.d.store.config.ui.snappingEnabled = e.target.checked;
            _via_util_msg_show('Snapping ' + (e.target.checked ? 'enabled' : 'disabled'));
        });
        addControl('Enable Snapping: ', snapCheckbox);
        var jumpCheckbox = document.createElement('input');
        jumpCheckbox.type = 'checkbox';
        jumpCheckbox.checked = this.via.d.store.config.ui.jumpingEnabled;
        jumpCheckbox.addEventListener('change', (e) => {
            this.via.d.store.config.ui.jumpingEnabled = e.target.checked;
            _via_util_msg_show('Jumping ' + (e.target.checked ? 'enabled' : 'disabled'));
        });
        addControl('Enable Jumping: ', jumpCheckbox);
        var colourblindCheckbox = document.createElement('input');
        colourblindCheckbox.type = 'checkbox';
        colourblindCheckbox.checked = this.via.d.store.config.ui.colourblind_mode || false;
        colourblindCheckbox.addEventListener('change', (e) => {
            this.via.d.store.config.ui.colourblind_mode = e.target.checked;
            this._redraw_all();
            _via_util_msg_show('Colourblind preview ' + (e.target.checked ? 'enabled' : 'disabled'));
        });
        addControl('Colourblind Preview: ', colourblindCheckbox);
        var neonCheckbox = document.createElement('input');
        neonCheckbox.type = 'checkbox';
        neonCheckbox.checked = this.via.d.store.config.ui.neon_drawing_line || false;
        neonCheckbox.addEventListener('change', (e) => {
            this.via.d.store.config.ui.neon_drawing_line = e.target.checked;
            this._redraw_all();
            _via_util_msg_show('Neon drawing ' + (e.target.checked ? 'enabled' : 'disabled'));
        });
        addControl('Neon Drawing Line: ', neonCheckbox);
        settingsModal.appendChild(modalContent);
        document.body.appendChild(settingsModal);
        var settingsButton = _via_util_get_svg_button('micon_settings', 'Settings');
        settingsButton.addEventListener('click', () => {
            settingsModal.style.display = settingsModal.style.display === 'none' ? 'flex' : 'none';
        });
        this.c.appendChild(settingsButton);
    };
})();
// draw override for colourblind/neon modes
(function () {
    var originalDrawFunction = _via_file_annotator.prototype._draw;
    _via_file_annotator.prototype._draw = function (ctx, xy, isSelected, borderColor) {
        if (borderColor === "red" || borderColor === "green") {
            if (this.d.store.config.ui.colourblind_mode) {
                borderColor = borderColor === "red" ? "yellow" : "#0000ff";
            }
        } else if (this.d.store.config.ui.neon_drawing_line) {
            borderColor = "#00ffff";
        }
        originalDrawFunction.call(this, ctx, xy, isSelected, borderColor);
    };
})();
// fix persistence issue on mousemove
(function () {
    var originalMouseMoveHandler = _via_file_annotator.prototype._rinput_mousemove_handler;
    _via_file_annotator.prototype._rinput_mousemove_handler = function (event) {
        event.stopPropagation();
        var mouseX = event.offsetX, mouseY = event.offsetY;
        this.last_cx = mouseX;
        this.last_cy = mouseY;
        if (this._is_magnifier_enabled) this._magnifier_update_position();
        if (this.jumpMode && this.jump.start && this.jump.end) return;
        var tempPoints = this.user_input_pts.slice();
        tempPoints.push(mouseX, mouseY);
        this._tmpreg_clear();
        if (this.va.region_draw_shape === _VIA_RSHAPE.EXTREME_RECTANGLE) {
            if (this.state_id !== _VIA_RINPUT_STATE.REGION_SELECTED) {
                this._tmpreg_draw_crosshair(this.last_cx, this.last_cy);
            }
        }
        if (
            this.state_id === _VIA_RINPUT_STATE.REGION_DRAW_ONGOING ||
            this.state_id === _VIA_RINPUT_STATE.REGION_DRAW_NCLICK_ONGOING
        ) {
            this._tmpreg_draw_region(this.va.region_draw_shape, tempPoints);
            return;
        }
        originalMouseMoveHandler.call(this, event);
    };
})();
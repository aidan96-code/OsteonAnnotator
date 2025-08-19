// static/js/test_via.js
document.addEventListener('DOMContentLoaded', () => {
  const SUBMIT_URL = '/submit_annotations';
  const TEST_MODE = document.body.dataset.mode;
  const IMG_NAME = document.body.dataset.image;

  const beginBtn = document.getElementById('beginTest');
  const fsBtn = document.getElementById('toggleFS');
  const viaFrame = document.getElementById('viaFrame');
  const csvInput = document.getElementById('csvFile');
  const submitBtn = document.getElementById('submitBtn');
  const resultEl = document.getElementById('result');

  if (!beginBtn || !fsBtn || !viaFrame || !csvInput || !submitBtn || !resultEl) {
    console.warn('test_via.js: missing DOM elements');
    return;
  }

  let startTime = null;

  // begin
  beginBtn.onclick = () => {
    startTime = Date.now();
    beginBtn.disabled = true;
    csvInput.disabled = false;
    submitBtn.disabled = false;
    resultEl.textContent = '';
  };

  // fullscreen button (not sure anymore which one works, too late to change, safer to keep it here)
  fsBtn.onclick = () => {
    if (!document.fullscreenElement) viaFrame.requestFullscreen();
    else document.exitFullscreen();
  };
  document.addEventListener('fullscreenchange', () => {
    fsBtn.textContent = document.fullscreenElement
      ? 'Exit Fullscreen' : 'Fullscreen VIA';
  });

  // submit button
  submitBtn.onclick = () => {
    if (!startTime) return alert('Click “Begin Test” first.');
    const file = csvInput.files[0];
    if (!file) return resultEl.textContent = '⚠️ Please select a CSV file.';

    const reader = new FileReader();
    reader.onload = e => {
      const csv = e.target.result;
      const duration = (Date.now() - startTime) / 1000;

      fetch(SUBMIT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: TEST_MODE,
          image: IMG_NAME,
          csv: csv,
          time: duration
        })
      })
        .then(r => r.json())
        .then(data => {
          if (data.accuracy != null) {
          if (data.accuracy >= 80) {
            resultEl.innerText = `✅ You scored ${data.accuracy}% in ${data.time.toFixed(2)}s — you may proceed!`;
          } else {
            resultEl.innerText = `⚠️ You scored ${data.accuracy}% in ${data.time.toFixed(2)}s. 80% required to pass. Try again or unlock with the password.`;
          }

            if (data.overlay_url) {
              const btn = document.createElement('button');
              btn.textContent = 'Show Differences';
              btn.style.display = 'block';
              btn.style.marginTop = '0.5rem';
              btn.onclick = () => {
                const img = document.createElement('img');
                img.src = data.overlay_url + `?v=${Date.now()}`;
                img.style.maxWidth = '100%';
                img.style.marginTop = '1rem';
                resultEl.appendChild(img);
                btn.disabled = true;
              };
              resultEl.appendChild(btn);
            }
          } else {
            resultEl.textContent = '❌ ' + (data.error || 'Submission failed.');
          }
        })
        .catch(_ => {
          resultEl.textContent = '❌ Network or server error.';
        });
    };
    reader.readAsText(file);
  };
});

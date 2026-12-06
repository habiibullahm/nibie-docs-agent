export const CHAT_PAGE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>NibieRouter docs agent</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 40rem; margin: 2rem auto; padding: 0 1rem; }
    label { display: block; margin-bottom: 0.5rem; font-weight: 600; }
    textarea { width: 100%; min-height: 5rem; font: inherit; padding: 0.5rem; }
  button { margin-top: 0.5rem; padding: 0.5rem 1rem; font: inherit; cursor: pointer; }
    #answer { margin-top: 1.5rem; white-space: pre-wrap; }
    #sources { margin-top: 1rem; font-size: 0.9rem; color: #333; }
    .error { color: #b00020; }
  </style>
</head>
<body>
  <h1>NibieRouter docs</h1>
  <p>Ask about the public API, pricing, and setup. Answers cite retrieved doc passages.</p>
  <form id="form">
    <label for="q">Question</label>
    <textarea id="q" name="question" maxlength="500" required></textarea>
    <button type="submit">Ask</button>
  </form>
  <div id="answer" aria-live="polite"></div>
  <div id="sources"></div>
  <script>
    const form = document.getElementById('form');
    const q = document.getElementById('q');
    const answer = document.getElementById('answer');
    const sources = document.getElementById('sources');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      answer.textContent = 'Thinking…';
      answer.classList.remove('error');
      sources.textContent = '';
      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q.value.trim() }),
        });
        const data = await res.json();
        if (!res.ok) {
          answer.textContent = data.error || 'Request failed';
          answer.classList.add('error');
          return;
        }
        answer.textContent = data.answer || '';
        sources.replaceChildren();
        const allowedOrigin = 'https://router.nibie.app';
        if (data.sources?.length) {
          for (const s of data.sources) {
            const row = document.createElement('div');
            const prefix = document.createElement('span');
            prefix.textContent = '[' + s.index + '] ' + (s.heading ?? '') + ' — ';
            row.appendChild(prefix);
            let url = typeof s.url === 'string' ? s.url : '';
            try {
              const parsed = new URL(url);
              if (parsed.origin === allowedOrigin) {
                const a = document.createElement('a');
                a.href = parsed.href;
                a.textContent = parsed.href;
                row.appendChild(a);
              } else {
                const fallback = document.createElement('span');
                fallback.textContent = url;
                row.appendChild(fallback);
              }
            } catch {
              const fallback = document.createElement('span');
              fallback.textContent = url;
              row.appendChild(fallback);
            }
            sources.appendChild(row);
          }
        }
      } catch (err) {
        answer.textContent = 'Network error';
        answer.classList.add('error');
      }
    });
  </script>
</body>
</html>`;
export const CHAT_PAGE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>NibieRouter docs assistant</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      line-height: 1.5;
      color: #111;
      background: #fafafa;
      margin: 0;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    .wrap {
      width: 100%;
      max-width: 680px;
      margin: 0 auto;
      padding: 2rem 1rem 3rem;
      flex: 1;
    }
  header h1 { font-size: 1.35rem; font-weight: 600; margin: 0 0 0.35rem; }
    header p { margin: 0 0 1.75rem; color: #444; font-size: 0.95rem; }
    label { display: block; margin-bottom: 0.4rem; font-size: 0.85rem; font-weight: 600; color: #333; }
    textarea {
      width: 100%;
      min-height: 5.5rem;
      font: inherit;
      padding: 0.65rem 0.75rem;
      border: 1px solid #ccc;
      border-radius: 8px;
      background: #fff;
      resize: vertical;
    }
    textarea:focus {
      outline: 2px solid #111;
      outline-offset: 1px;
      border-color: #999;
    }
    .actions { margin-top: 0.75rem; }
    button[type="submit"] {
      font: inherit;
      padding: 0.55rem 1.1rem;
      border: none;
      border-radius: 8px;
      background: #111;
      color: #fff;
      cursor: pointer;
      font-weight: 500;
    }
    button[type="submit"]:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    #answer-card {
      margin-top: 1.5rem;
      display: none;
    }
    #answer-card.visible { display: block; }
    #answer-card-inner {
      background: #fff;
      border: 1px solid #e5e5e5;
      border-radius: 10px;
      padding: 1rem 1.1rem;
    }
    #answer {
      white-space: pre-wrap;
      margin: 0;
      font-size: 0.98rem;
    }
    #answer.error { color: #9f2d2d; }
    #sources {
      margin: 0.85rem 0 0;
      padding: 0;
      list-style: none;
      font-size: 0.85rem;
    }
    #sources li { margin: 0.25rem 0; }
    #sources a { color: #1a4fd6; text-decoration: none; }
    #sources a:hover { text-decoration: underline; }
    .site-footer {
      text-align: center;
      padding: 1rem;
      font-size: 0.8rem;
      color: #666;
      border-top: 1px solid #eee;
      background: #fff;
    }
    .site-footer a { color: #444; }
  </style>
</head>
<body>
  <main class="wrap">
    <header>
      <h1>NibieRouter docs assistant</h1>
      <p>Ask about the API, pricing, and setup. Answers cite the docs.</p>
    </header>
    <form id="form">
      <label for="q">Your question</label>
      <textarea id="q" name="question" maxlength="500" required placeholder="How does billing work?"></textarea>
      <div class="actions">
        <button type="submit" id="submit-btn">Ask</button>
      </div>
    </form>
    <section id="answer-card" aria-live="polite">
      <div id="answer-card-inner">
        <p id="answer"></p>
        <ol id="sources"></ol>
      </div>
    </section>
  </main>
  <footer class="site-footer">
    Powered by <a href="https://router.nibie.app" rel="noopener noreferrer">NibieRouter</a>
  </footer>
  <script>
    const form = document.getElementById('form');
    const q = document.getElementById('q');
    const submitBtn = document.getElementById('submit-btn');
    const answerCard = document.getElementById('answer-card');
    const answer = document.getElementById('answer');
    const sources = document.getElementById('sources');
    const allowedOrigin = 'https://router.nibie.app';

    q.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = q.value.trim();
      if (!text) return;
      submitBtn.disabled = true;
      answerCard.classList.add('visible');
      answer.textContent = 'Thinking…';
      answer.classList.remove('error');
      sources.replaceChildren();
      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: text }),
        });
        const data = await res.json();
        if (!res.ok) {
          answer.textContent = data.error || 'Request failed';
          answer.classList.add('error');
          return;
        }
        answer.textContent = data.answer || '';
        sources.replaceChildren();
        if (data.sources?.length) {
          for (const s of data.sources) {
            const li = document.createElement('li');
            const label = document.createElement('span');
            label.textContent = '[' + s.index + '] ';
            li.appendChild(label);
            let url = typeof s.url === 'string' ? s.url : '';
            try {
              const parsed = new URL(url);
              if (parsed.origin === allowedOrigin) {
                const a = document.createElement('a');
                a.href = parsed.href;
                a.textContent = (s.heading ? s.heading + ' — ' : '') + parsed.href;
                li.appendChild(a);
              } else {
                const span = document.createElement('span');
                span.textContent = (s.heading ?? '') + ' — ' + url;
                li.appendChild(span);
              }
            } catch {
              const span = document.createElement('span');
              span.textContent = (s.heading ?? '') + ' — ' + url;
              li.appendChild(span);
            }
            sources.appendChild(li);
          }
        }
      } catch (err) {
        answer.textContent = 'Network error';
        answer.classList.add('error');
      } finally {
        submitBtn.disabled = false;
      }
    });
  </script>
</body>
</html>`;
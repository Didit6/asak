(() => {
  const $ = id => document.getElementById(id);
  const STORE = 'axak.puter.chat.v2';

  let chats = load();
  let activeId = chats[0]?.id || null;
  let busy = false;

  const model = () => $('modelSelect').value;

  function load() {
    try {
      const x = JSON.parse(localStorage.getItem(STORE));
      return Array.isArray(x) ? x : [];
    } catch {
      return [];
    }
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify(chats));
    } catch {
      toast('Browser storage is full; this chat may not be saved.');
    }
  }

  const active = () => chats.find(c => c.id === activeId);

  function toast(s) {
    $('toast').textContent = s;
    $('toast').classList.add('show');

    setTimeout(
      () => $('toast').classList.remove('show'),
      2300
    );
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  function md(s) {
    const h = window.marked
      ? marked.parse(s)
      : `<p>${esc(s).replace(/\n/g, '<br>')}</p>`;

    return window.DOMPurify
      ? DOMPurify.sanitize(h)
      : `<p>${esc(s).replace(/\n/g, '<br>')}</p>`;
  }

  function messageHtml(m, i) {
    const u = m.role === 'user';

    return `
      <article class="message ${u ? 'user' : ''}">
        <div class="message-avatar">${u ? 'Y' : 'A'}</div>

        <div class="message-body">
          ${
            u
              ? `<p>${esc(m.content).replace(/\n/g, '<br>')}</p>`
              : md(m.content)
          }

          ${
            !u
              ? `<div class="message-tools">
                   <button data-copy="${i}">Copy response</button>
                 </div>`
              : ''
          }
        </div>
      </article>
    `;
  }

  function render() {
    $('chatList').innerHTML = chats.length
      ? chats.map(c => `
          <div class="history-item ${c.id === activeId ? 'active' : ''}"
               data-id="${esc(c.id)}">

            <span>▤ &nbsp;${esc(c.title || 'New chat')}</span>

            <button
              data-delete="${esc(c.id)}"
              title="Delete chat"
            >×</button>

          </div>
        `).join('')
      : '<div class="empty-history">Your conversations will appear here.</div>';

    const c = active();

    $('welcome').style.display =
      c && c.messages.length ? 'none' : 'block';

    $('messages').innerHTML = c
      ? c.messages.map(messageHtml).join('')
      : '';

    $('conversation').scrollTop =
      $('conversation').scrollHeight;
  }

  function newChat() {
    const c = {
      id: (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()),
      title: 'New chat',
      messages: []
    };

    chats.unshift(c);
    activeId = c.id;

    save();
    render();

    $('promptInput').focus();
  }

  function setBusy(v) {
    busy = v;

    $('sendBtn').disabled = v;
    $('sendBtn').textContent = v ? '…' : '↑';
    $('modelSelect').disabled = v;
  }

  async function checkAuth() {
    try {
      const yes = !!(
        window.puter &&
        await puter.auth.isSignedIn()
      );

      if (yes) {
        const u = await puter.auth.getUser();

        $('accountName').textContent =
          u?.username || 'Puter user';

        $('accountStatus').textContent = 'Connected';
      } else {
        $('accountName').textContent = 'Guest';

        $('accountStatus').textContent =
          'Puter sign-in if needed';
      }
    } catch {
      $('accountName').textContent = 'Guest';

      $('accountStatus').textContent =
        'Puter sign-in if needed';
    }
  }

  // Matches the tutorial's documented
  // string-prompt + stream:true call shape.
  function makePrompt(messages) {
    const transcript = messages
      .slice(-20)
      .map(m =>
        `${m.role === 'user' ? 'User' : 'Assistant'}:\n${m.content}`
      )
      .join('\n\n');

    return `Continue this conversation as a helpful AI assistant. Use the transcript as context.

${transcript}

Assistant:`;
  }

  async function send(raw) {
    const text = raw.trim();

    if (!text || busy) return;

    if (!window.puter?.ai?.chat) {
      toast('Puter.js did not load. Check your connection and reload.');
      return;
    }

    if (!activeId) newChat();

    const c = active();

    c.messages.push({
      role: 'user',
      content: text
    });

    if (c.messages.length === 1) {
      c.title =
        text.slice(0, 34) +
        (text.length > 34 ? '…' : '');
    }

    $('promptInput').value = '';
    $('promptInput').style.height = 'auto';

    save();
    render();
    setBusy(true);

    const assistant = {
      role: 'assistant',
      content: ''
    };

    c.messages.push(assistant);

    const aiIndex = c.messages.length - 1;

    render();

    try {
      const prompt = makePrompt(
        c.messages.slice(0, -1)
      );

      const response = await puter.ai.chat(
        prompt,
        {
          model: model(),
          stream: true
        }
      );

      if (
        response &&
        typeof response[Symbol.asyncIterator] === 'function'
      ) {
        for await (const part of response) {
          if (
            typeof part?.text === 'string' &&
            part.text
          ) {
            assistant.content += part.text;

            const body =
              $('messages')
                .children[aiIndex]
                ?.querySelector('.message-body');

            if (body) {
              body.innerHTML =
                md(assistant.content) +
                `<div class="message-tools">
                   <button data-copy="${aiIndex}">
                     Copy response
                   </button>
                 </div>`;

              $('conversation').scrollTop =
                $('conversation').scrollHeight;
            }
          }
        }
      } else if (typeof response === 'string') {
        assistant.content = response;
      } else if (response?.message?.content) {
        assistant.content = Array.isArray(
          response.message.content
        )
          ? response.message.content
              .map(x => x?.text || '')
              .join('\n')
          : String(response.message.content);
      } else {
        assistant.content =
          response?.text ||
          'The model returned an empty response.';
      }

      if (!assistant.content.trim()) {
        assistant.content =
          'The model returned an empty response.';
      }

      save();
    } catch (e) {
      assistant.content =
        `I couldn't complete that request. ${e?.message || 'Please try again.'}

Check your connection, any Puter sign-in prompt, and whether this model is available.`;

      save();
    } finally {
      setBusy(false);
      render();
    }
  }

  $('chatForm').addEventListener('submit', e => {
    e.preventDefault();
    send($('promptInput').value);
  });

  $('promptInput').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      $('chatForm').requestSubmit();
    }
  });

  $('promptInput').addEventListener('input', () => {
    const t = $('promptInput');

    t.style.height = 'auto';

    t.style.height =
      Math.min(t.scrollHeight, 170) + 'px';
  });

  $('newChat').onclick = newChat;

  $('clearChat').onclick = () => {
    const c = active();

    if (c) {
      c.messages = [];
      c.title = 'New chat';

      save();
      render();
    }
  };

  $('chatList').addEventListener('click', e => {
    const d = e.target.closest('[data-delete]');

    if (d) {
      e.stopPropagation();

      const id = d.dataset.delete;

      chats = chats.filter(c => c.id !== id);

      if (activeId === id) {
        activeId = chats[0]?.id || null;
      }

      save();
      render();

      return;
    }

    const item = e.target.closest('[data-id]');

    if (item) {
      activeId = item.dataset.id;

      render();

      $('sidebar').classList.remove('open');
    }
  });

  $('messages').addEventListener('click', async e => {
    const b = e.target.closest('[data-copy]');

    if (!b) return;

    const m = active()?.messages[
      Number(b.dataset.copy)
    ];

    if (m) {
      try {
        await navigator.clipboard.writeText(m.content);
        toast('Copied to clipboard');
      } catch {
        toast('Clipboard permission unavailable');
      }
    }
  });

  document
    .querySelectorAll('.suggestion')
    .forEach(b =>
      b.addEventListener('click', () =>
        send(b.dataset.prompt)
      )
    );

  $('accountBtn').onclick = () =>
    $('modal').classList.add('show');

  $('modalClose').onclick = () =>
    $('modal').classList.remove('show');

  $('modal').addEventListener('click', e => {
    if (e.target === $('modal')) {
      $('modal').classList.remove('show');
    }
  });

  $('signInBtn').onclick = async () => {
    try {
      await puter.auth.signIn();

      $('modal').classList.remove('show');

      await checkAuth();

      toast('Puter account connected');
    } catch (e) {
      toast(e?.message || 'Sign in was cancelled');
    }
  };

  $('openSidebar').onclick = () =>
    $('sidebar').classList.add('open');

  $('closeSidebar').onclick = () =>
    $('sidebar').classList.remove('open');

  checkAuth();
  render();
})();
(() => {
  'use strict';

  const $ = id => document.getElementById(id);

  const STORE = 'axak.puter.chat.v3';
  const UPLOAD_DIR = 'axak-uploads';

  // Claude file attachment limit documented by Puter.
  const MAX_FILE_SIZE = 30 * 1024 * 1024;

  let chats = loadChats();
  let activeId = chats[0]?.id || null;

  let pendingFiles = [];
  let busy = false;
  let toastTimer = null;

  const model = () => $('modelSelect').value;

  // --------------------------------------------------
  // STORAGE
  // --------------------------------------------------

  function loadChats() {
    try {
      const data = JSON.parse(localStorage.getItem(STORE));

      return Array.isArray(data)
        ? data
        : [];
    } catch {
      return [];
    }
  }

  function saveChats() {
    try {
      localStorage.setItem(
        STORE,
        JSON.stringify(chats)
      );
    } catch {
      toast(
        'Browser storage is full. Some chat history may not be saved.'
      );
    }
  }

  function activeChat() {
    return chats.find(chat => chat.id === activeId);
  }

  function createId() {
    if (crypto.randomUUID) {
      return crypto.randomUUID();
    }

    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  // --------------------------------------------------
  // HELPERS
  // --------------------------------------------------

  function toast(message) {
    const el = $('toast');

    el.textContent = message;
    el.classList.add('show');

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      el.classList.remove('show');
    }, 3000);
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char]);
  }

  function formatSize(bytes) {
    if (!Number.isFinite(bytes)) {
      return 'Unknown size';
    }

    if (bytes < 1024) {
      return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }

    if (bytes < 1024 * 1024 * 1024) {
      return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
    }

    return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
  }

  function fileIcon(file) {
    const name = file.name || '';
    const ext = name.includes('.')
      ? name.split('.').pop().toLowerCase()
      : '';

    const type = file.type || '';

    if (type.startsWith('image/')) return '▧';
    if (type.startsWith('video/')) return '▶';
    if (type.startsWith('audio/')) return '♫';

    if ([
      'pdf'
    ].includes(ext)) return 'PDF';

    if ([
      'zip', 'rar', '7z', 'tar', 'gz'
    ].includes(ext)) return 'ZIP';

    if ([
      'js', 'ts', 'jsx', 'tsx', 'py',
      'php', 'java', 'c', 'cpp', 'go',
      'rs', 'html', 'css', 'json'
    ].includes(ext)) return '</>';

    if ([
      'doc', 'docx', 'odt', 'rtf'
    ].includes(ext)) return 'DOC';

    if ([
      'xls', 'xlsx', 'csv', 'ods'
    ].includes(ext)) return 'XLS';

    if ([
      'ppt', 'pptx', 'odp'
    ].includes(ext)) return 'PPT';

    return 'FILE';
  }

  function renderMarkdown(value) {
    const source = String(value || '');

    let html;

    if (window.marked) {
      html = window.marked.parse(source);
    } else {
      html = `<p>${escapeHTML(source).replace(/\n/g, '<br>')}</p>`;
    }

    if (window.DOMPurify) {
      return window.DOMPurify.sanitize(html);
    }

    return `<p>${escapeHTML(source).replace(/\n/g, '<br>')}</p>`;
  }

  function getErrorMessage(error) {
    const message = error?.message || String(error);

    if (
      error?.code === 'storage_limit_reached' ||
      error?.status === 413
    ) {
      return 'Puter storage quota is full. Delete unused uploaded files or use another account.';
    }

    if (
      /sign.?in|auth|unauthorized/i.test(message)
    ) {
      return 'Puter authentication is required. Connect your Puter account and try again.';
    }

    if (
      /quota|too large|size limit|input_too_large/i.test(message)
    ) {
      return 'The file or request exceeds the available size limit.';
    }

    return message;
  }

  // --------------------------------------------------
  // CHAT CREATION
  // --------------------------------------------------

  function newChat() {
    const chat = {
      id: createId(),
      title: 'New chat',
      messages: []
    };

    chats.unshift(chat);

    activeId = chat.id;

    pendingFiles = [];

    saveChats();
    render();

    $('promptInput').focus();
  }

  function setBusy(value) {
    busy = value;

    $('sendBtn').disabled = value;
    $('sendBtn').textContent = value ? '…' : '↑';

    $('modelSelect').disabled = value;
    $('attachBtn').disabled = value;
    $('newChat').disabled = value;
  }

  // --------------------------------------------------
  // FILE ATTACHMENTS
  // --------------------------------------------------

  function addFiles(fileList) {
    if (busy) {
      toast('Wait until the current response finishes.');
      return;
    }

    const incoming = Array.from(fileList || []);

    if (!incoming.length) return;

    let added = 0;

    for (const file of incoming) {
      if (!(file instanceof File)) continue;

      if (file.size > MAX_FILE_SIZE) {
        toast(
          `${file.name}: exceeds the 30 MB Claude attachment limit.`
        );

        continue;
      }

      const duplicate = pendingFiles.some(existing =>
        existing.name === file.name &&
        existing.size === file.size &&
        existing.lastModified === file.lastModified
      );

      if (duplicate) continue;

      pendingFiles.push(file);

      added++;
    }

    if (added) {
      toast(`${added} file(s) attached.`);
    }

    renderAttachments();
  }

  function removePendingFile(index) {
    pendingFiles.splice(index, 1);

    renderAttachments();
  }

  function renderAttachments() {
    const container = $('attachmentList');

    container.innerHTML = pendingFiles
      .map((file, index) => `
        <div class="attachment">

          <div class="attachment-icon">
            ${escapeHTML(fileIcon(file))}
          </div>

          <div class="attachment-info">

            <span class="attachment-name"
                  title="${escapeHTML(file.name)}">
              ${escapeHTML(file.name)}
            </span>

            <span class="attachment-size">
              ${escapeHTML(formatSize(file.size))}
            </span>

          </div>

          <button
            class="attachment-remove"
            type="button"
            data-remove-file="${index}"
            aria-label="Remove ${escapeHTML(file.name)}"
          >×</button>

        </div>
      `)
      .join('');
  }

  async function uploadPendingFiles() {
    if (!pendingFiles.length) {
      return [];
    }

    if (!window.puter?.fs?.upload) {
      throw new Error(
        'Puter Filesystem is unavailable. Reload the page and try again.'
      );
    }

    const files = [...pendingFiles];

    toast(`Uploading ${files.length} file(s)...`);

    const uploaded = await puter.fs.upload(
      files,
      UPLOAD_DIR,
      {
        createMissingParents: true,
        dedupeName: true,

        progress: (operationId, progress) => {
          const percent = Math.round(progress);

          $('sendBtn').textContent = `${percent}%`;
        }
      }
    );

    const items = Array.isArray(uploaded)
      ? uploaded
      : [uploaded];

    if (items.length !== files.length) {
      throw new Error(
        'The upload result does not match the selected files.'
      );
    }

    return items.map((item, index) => {
      if (!item?.path) {
        throw new Error(
          `Puter did not return a storage path for ${files[index].name}.`
        );
      }

      return {
        name: files[index].name,
        size: files[index].size,
        type: files[index].type || 'application/octet-stream',
        path: item.path
      };
    });
  }

  // --------------------------------------------------
  // MESSAGE RENDERING
  // --------------------------------------------------

  function renderFileReferences(files) {
    if (!Array.isArray(files) || !files.length) {
      return '';
    }

    return `
      <div class="message-files">
        ${files.map(file => `
          <div class="message-file">

            <span>${escapeHTML(fileIcon(file))}</span>

            <div>
              <b>${escapeHTML(file.name)}</b>
              <small>${escapeHTML(formatSize(file.size))}</small>
            </div>

          </div>
        `).join('')}
      </div>
    `;
  }

  function renderMessage(message, index) {
    const isUser = message.role === 'user';

    const content = isUser
      ? `<p>${escapeHTML(message.content || '').replace(/\n/g, '<br>')}</p>`
      : renderMarkdown(message.content || '');

    return `
      <article class="message ${isUser ? 'user' : ''}">

        <div class="message-avatar">
          ${isUser ? 'Y' : 'A'}
        </div>

        <div class="message-body">

          ${renderFileReferences(message.files)}

          ${content}

          ${
            !isUser
              ? `
                <div class="message-tools">
                  <button type="button" data-copy="${index}">
                    Copy response
                  </button>
                </div>
              `
              : ''
          }

        </div>
      </article>
    `;
  }

  function render() {
    const list = $('chatList');

    list.innerHTML = chats.length
      ? chats.map(chat => `
          <div
            class="history-item ${chat.id === activeId ? 'active' : ''}"
            data-id="${escapeHTML(chat.id)}"
          >

            <span>
              ▤ &nbsp;${escapeHTML(chat.title || 'New chat')}
            </span>

            <button
              type="button"
              data-delete="${escapeHTML(chat.id)}"
              title="Delete chat"
            >×</button>

          </div>
        `).join('')
      : `
        <div class="empty-history">
          Your conversations will appear here.
        </div>
      `;

    const chat = activeChat();

    $('welcome').style.display =
      chat && chat.messages.length
        ? 'none'
        : 'block';

    $('messages').innerHTML = chat
      ? chat.messages.map(renderMessage).join('')
      : '';

    $('conversation').scrollTop =
      $('conversation').scrollHeight;

    renderAttachments();
  }

  // --------------------------------------------------
  // PUTER AUTHENTICATION
  // --------------------------------------------------

  async function checkAuth() {
    try {
      if (!window.puter?.auth) {
        $('accountName').textContent = 'Guest';
        $('accountStatus').textContent = 'Puter unavailable';
        return;
      }

      const signedIn = await puter.auth.isSignedIn();

      if (!signedIn) {
        $('accountName').textContent = 'Guest';
        $('accountStatus').textContent = 'Sign in if needed';
        return;
      }

      const user = await puter.auth.getUser();

      $('accountName').textContent =
        user?.username || 'Puter user';

      $('accountStatus').textContent = 'Connected';

    } catch {
      $('accountName').textContent = 'Guest';
      $('accountStatus').textContent = 'Sign in if needed';
    }
  }

  // --------------------------------------------------
  // BUILD PUTER MESSAGES
  // --------------------------------------------------

  function buildPuterMessages(chat) {
    return chat.messages
      .filter(message =>
        message.role === 'user' ||
        message.role === 'assistant'
      )
      .map(message => {
        if (
          message.role === 'assistant' ||
          !message.files?.length
        ) {
          return {
            role: message.role,
            content: message.content || ''
          };
        }

        const content = message.files.map(file => ({
          type: 'file',
          puter_path: file.path
        }));

        content.push({
          type: 'text',
          text: message.content || 'Please analyze the attached files.'
        });

        return {
          role: 'user',
          content
        };
      });
  }

  // --------------------------------------------------
  // SEND MESSAGE
  // --------------------------------------------------

  async function send(raw) {
    const text = String(raw || '').trim();

    if (busy) return;

    if (!text && !pendingFiles.length) {
      return;
    }

    if (!window.puter?.ai?.chat) {
      toast(
        'Puter.js did not load. Check your internet connection.'
      );

      return;
    }

    if (!activeId) {
      newChat();
    }

    const chat = activeChat();

    if (!chat) return;

    setBusy(true);

    let uploadedFiles = [];

    try {
      // Upload selected files first.
      uploadedFiles = await uploadPendingFiles();

      const userMessage = {
        role: 'user',
        content: text,
        files: uploadedFiles,
        timestamp: Date.now()
      };

      chat.messages.push(userMessage);

      if (chat.messages.length === 1) {
        chat.title = (
          text ||
          uploadedFiles.map(file => file.name).join(', ') ||
          'New chat'
        ).slice(0, 38);
      }

      // Clear pending files after successful upload.
      pendingFiles = [];

      $('promptInput').value = '';
      $('promptInput').style.height = 'auto';

      saveChats();
      render();

      const assistantMessage = {
        role: 'assistant',
        content: '',
        timestamp: Date.now()
      };

      chat.messages.push(assistantMessage);

      const assistantIndex =
        chat.messages.length - 1;

      render();

      // Rebuild full conversation, including file references.
      const messages = buildPuterMessages({
        messages: chat.messages.slice(0, -1)
      });

      // Ensure the current request contains a user message.
      const response = await puter.ai.chat(
        messages,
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
          if (typeof part?.text !== 'string') {
            continue;
          }

          assistantMessage.content += part.text;

          updateStreamingMessage(
            assistantMessage,
            assistantIndex
          );
        }
      } else {
        const result =
          response?.message?.content ??
          response?.text ??
          response;

        assistantMessage.content =
          typeof result === 'string'
            ? result
            : Array.isArray(result)
              ? result.map(item => item?.text || '').join('\n')
              : JSON.stringify(result);
      }

      if (!assistantMessage.content.trim()) {
        assistantMessage.content =
          'The model returned an empty response.';
      }

      saveChats();

    } catch (error) {
      const message = getErrorMessage(error);

      // If upload failed before the user message was saved,
      // retain pending files so the user can retry.
      if (uploadedFiles.length === 0 && pendingFiles.length === 0) {
        // No automatic file deletion: uploaded files may already
        // exist in the user's Puter storage.
      }

      const chatNow = activeChat();

      if (chatNow) {
        const last = chatNow.messages.at(-1);

        if (
          last?.role === 'assistant' &&
          !last.content
        ) {
          last.content = `I couldn't complete that request.\n\n${message}`;
        } else {
          chatNow.messages.push({
            role: 'assistant',
            content: `I couldn't complete that request.\n\n${message}`,
            timestamp: Date.now()
          });
        }
      }

      saveChats();

      toast(message);

    } finally {
      setBusy(false);
      render();
    }
  }

  function updateStreamingMessage(message, index) {
    const article = $('messages').children[index];

    const body = article?.querySelector('.message-body');

    if (!body) return;

    body.innerHTML =
      renderMarkdown(message.content) +
      `
        <div class="message-tools">
          <button type="button" data-copy="${index}">
            Copy response
          </button>
        </div>
      `;

    $('conversation').scrollTop =
      $('conversation').scrollHeight;
  }

  // --------------------------------------------------
  // INPUT EVENTS
  // --------------------------------------------------

  $('chatForm').addEventListener('submit', event => {
    event.preventDefault();

    send($('promptInput').value);
  });

  $('promptInput').addEventListener('keydown', event => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.isComposing
    ) {
      event.preventDefault();

      $('chatForm').requestSubmit();
    }
  });

  $('promptInput').addEventListener('input', () => {
    const input = $('promptInput');

    input.style.height = 'auto';

    input.style.height =
      `${Math.min(input.scrollHeight, 170)}px`;
  });

  // --------------------------------------------------
  // FILE PICKER
  // --------------------------------------------------

  $('attachBtn').addEventListener('click', () => {
    if (busy) return;

    $('fileInput').click();
  });

  $('fileInput').addEventListener('change', event => {
    addFiles(event.target.files);

    // Reset input so the same file can be selected again.
    event.target.value = '';
  });

  $('attachmentList').addEventListener('click', event => {
    const button = event.target.closest('[data-remove-file]');

    if (!button) return;

    removePendingFile(
      Number(button.dataset.removeFile)
    );
  });

  // --------------------------------------------------
  // DRAG AND DROP
  // --------------------------------------------------

  const dropOverlay = $('dropOverlay');

  let dragDepth = 0;

  document.addEventListener('dragenter', event => {
    if (!event.dataTransfer?.types?.includes('Files')) {
      return;
    }

    event.preventDefault();

    dragDepth++;

    if (!busy) {
      dropOverlay.classList.add('active');
    }
  });

  document.addEventListener('dragover', event => {
    if (event.dataTransfer?.types?.includes('Files')) {
      event.preventDefault();
    }
  });

  document.addEventListener('dragleave', event => {
    if (!event.dataTransfer?.types?.includes('Files')) {
      return;
    }

    dragDepth = Math.max(0, dragDepth - 1);

    if (dragDepth === 0) {
      dropOverlay.classList.remove('active');
    }
  });

  document.addEventListener('drop', event => {
    if (!event.dataTransfer?.files?.length) {
      return;
    }

    event.preventDefault();

    dragDepth = 0;

    dropOverlay.classList.remove('active');

    addFiles(event.dataTransfer.files);
  });

  // --------------------------------------------------
  // CHAT HISTORY EVENTS
  // --------------------------------------------------

  $('newChat').addEventListener('click', () => {
    if (busy) return;

    newChat();
  });

  $('clearChat').addEventListener('click', () => {
    if (busy) return;

    const chat = activeChat();

    if (!chat) return;

    chat.messages = [];
    chat.title = 'New chat';

    saveChats();
    render();

    toast('Current chat cleared.');
  });

  $('chatList').addEventListener('click', event => {
    const deleteButton =
      event.target.closest('[data-delete]');

    if (deleteButton) {
      event.stopPropagation();

      if (busy) return;

      const id = deleteButton.dataset.delete;

      chats = chats.filter(chat => chat.id !== id);

      if (activeId === id) {
        activeId = chats[0]?.id || null;
      }

      saveChats();
      render();

      return;
    }

    const item = event.target.closest('[data-id]');

    if (!item || busy) return;

    activeId = item.dataset.id;

    pendingFiles = [];

    render();

    $('sidebar').classList.remove('open');
  });

  // --------------------------------------------------
  // COPY RESPONSE
  // --------------------------------------------------

  $('messages').addEventListener('click', async event => {
    const button = event.target.closest('[data-copy]');

    if (!button) return;

    const chat = activeChat();

    const message = chat?.messages[
      Number(button.dataset.copy)
    ];

    if (!message) return;

    try {
      await navigator.clipboard.writeText(
        message.content || ''
      );

      toast('Copied to clipboard.');

    } catch {
      toast('Clipboard permission unavailable.');
    }
  });

  // --------------------------------------------------
  // SUGGESTIONS
  // --------------------------------------------------

  document
    .querySelectorAll('.suggestion')
    .forEach(button => {
      button.addEventListener('click', () => {
        send(button.dataset.prompt);
      });
    });

  // --------------------------------------------------
  // ACCOUNT MODAL
  // --------------------------------------------------

  $('accountBtn').addEventListener('click', () => {
    $('modal').classList.add('show');
  });

  $('modalClose').addEventListener('click', () => {
    $('modal').classList.remove('show');
  });

  $('modal').addEventListener('click', event => {
    if (event.target === $('modal')) {
      $('modal').classList.remove('show');
    }
  });

  $('signInBtn').addEventListener('click', async () => {
    try {
      if (!window.puter?.auth) {
        throw new Error('Puter authentication is unavailable.');
      }

      await puter.auth.signIn();

      $('modal').classList.remove('show');

      await checkAuth();

      toast('Puter account connected.');

    } catch (error) {
      toast(getErrorMessage(error));
    }
  });

  // --------------------------------------------------
  // MOBILE SIDEBAR
  // --------------------------------------------------

  $('openSidebar').addEventListener('click', () => {
    $('sidebar').classList.add('open');
  });

  $('closeSidebar').addEventListener('click', () => {
    $('sidebar').classList.remove('open');
  });

  // --------------------------------------------------
  // INITIALIZE
  // --------------------------------------------------

  checkAuth();

  render();

})();
import { useState, useRef, useEffect } from 'react';
import Editor from '@monaco-editor/react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { MonacoBinding } from 'y-monaco';
import { STARTER_CODE } from '../basiccode.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:1234';
const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:1234';
const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];
const RUNNABLE = new Set(['javascript', 'typescript', 'python', 'c', 'cpp']);
const ACCEPTED_EXTENSIONS = '.js,.jsx,.ts,.tsx,.py,.c,.cpp,.cc,.h,.hpp,.html,.css,.json,.txt';
const MAX_UPLOAD_BYTES = 500 * 1024;

const EXT_TO_LANG = {
  js: { label: 'JavaScript', value: 'javascript' },
  jsx: { label: 'JavaScript', value: 'javascript' },
  ts: { label: 'TypeScript', value: 'typescript' },
  tsx: { label: 'TypeScript', value: 'typescript' },
  py: { label: 'Python', value: 'python' },
  c: { label: 'C', value: 'c' },
  cpp: { label: 'C++', value: 'cpp' },
  cc: { label: 'C++', value: 'cpp' },
  h: { label: 'C', value: 'c' },
  hpp: { label: 'C++', value: 'cpp' },
  html: { label: 'HTML', value: 'html' },
  css: { label: 'CSS', value: 'css' },
  json: { label: 'JSON', value: 'json' },
};

function getLangFromFilename(filename) {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return EXT_TO_LANG[ext] || { label: 'Plain Text', value: 'plaintext' };
}

export default function EditorPage({ name, roomId, passcode, onLeave }) {
  const [users, setUsers] = useState([]);
  const [files, setFiles] = useState(['main.js']);
  const [openTabs, setOpenTabs] = useState(['main.js']);
  const [activeFile, setActiveFile] = useState('main.js');
  const [newFileName, setNewFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [manageFiles, setManageFiles] = useState(false);

  const [status, setStatus] = useState('connecting');
  const [myClientId, setMyClientId] = useState(null);
  const [showPasscode, setShowPasscode] = useState(false);
  const [copiedField, setCopiedField] = useState('');
  const [fontSize, setFontSize] = useState(14);
  const [cursorPos, setCursorPos] = useState({ lineNumber: 1, column: 1 });
  const [editorReady, setEditorReady] = useState(false);

  const [running, setRunning] = useState(false);
  const [stdin, setStdin] = useState('');
  const [showConsole, setShowConsole] = useState(false);
  const [output, setOutput] = useState({
    stdout: '',
    stderr: '',
    exitCode: null,
    ranBy: '',
    file: '',
  });

  const cleanupRef = useRef(null);
  const bindingRef = useRef(null);
  const ydocRef = useRef(null);
  const yfilesRef = useRef(null);
  const youtputRef = useRef(null);
  const providerRef = useRef(null);
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    return () => cleanupRef.current?.();
  }, []);

  useEffect(() => {
    const styleId = 'collab-cursor-styles';
    let styleEl = document.getElementById(styleId);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    const rules = users
      .filter((u) => u.clientId !== myClientId)
      .map((u) => {
        const safeName = (u.name || 'User')
          .replace(/\\/g, '\\\\')
          .replace(/"/g, '\\"');
        const color = u.color || '#3b82f6';
        return `
          .yRemoteSelection-${u.clientId} {
            background-color: ${color}40;
          }
          .yRemoteSelectionHead-${u.clientId} {
            border-left-color: ${color};
          }
          .yRemoteSelectionHead-${u.clientId}::after {
            content: "${safeName}";
            background-color: ${color};
          }
        `;
      })
      .join('\n');

    styleEl.textContent = rules;
  }, [users, myClientId]);

  useEffect(() => {
    return () => {
      document.getElementById('collab-cursor-styles')?.remove();
    };
  }, []);

  useEffect(() => {
    if (!editorReady || !activeFile) return;

    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const ydoc = ydocRef.current;
    const provider = providerRef.current;
    if (!editor || !monaco || !ydoc || !provider) return;

    bindingRef.current?.destroy();
    bindingRef.current = null;

    const lang = getLangFromFilename(activeFile);
    const uri = monaco.Uri.parse(`file:///${activeFile}`);
    let model = monaco.editor.getModel(uri);

    if (!model) {
      model = monaco.editor.createModel('', lang.value, uri);
    }

    model.setEOL(0);
    editor.setModel(model);
    monaco.editor.setModelLanguage(model, lang.value);
    monaco.editor.setTheme('collab-dark');

    if (lang.value !== 'javascript' && lang.value !== 'typescript') {
      monaco.editor.setModelMarkers(model, 'javascript', []);
      monaco.editor.setModelMarkers(model, 'typescript', []);
    }

    const ytext = ydoc.getText(`file:${activeFile}`);
    bindingRef.current = new MonacoBinding(
      ytext,
      model,
      new Set([editor]),
      provider.awareness
    );
  }, [editorReady, activeFile]);

  function handleBeforeMount(monaco) {
    monacoRef.current = monaco;
    monaco.editor.defineTheme('collab-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [],
      colors: {
        'editor.background': '#0d1117',
        'editor.lineHighlightBackground': '#161b22',
        'editorGutter.background': '#0d1117',
        'editorLineNumber.foreground': '#484f58',
        'editorLineNumber.activeForeground': '#e6edf3',
        'editor.selectionBackground': '#264f78',
      },
    });
  }

  function handleEditorMount(editor) {
    editorRef.current = editor;

    const ydoc = new Y.Doc();
    setMyClientId(ydoc.clientID);

    const provider = new WebsocketProvider(WS_URL, roomId, ydoc);
    const yfiles = ydoc.getMap('files');
    const youtput = ydoc.getMap('output');

    ydocRef.current = ydoc;
    yfilesRef.current = yfiles;
    youtputRef.current = youtput;
    providerRef.current = provider;

    const handleStatus = ({ status: nextStatus }) => setStatus(nextStatus);
    provider.on('status', handleStatus);

    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    provider.awareness.setLocalStateField('user', { name, color });

    const updateUsers = () => {
      const list = [];
      provider.awareness.getStates().forEach((state, clientId) => {
        if (state.user) list.push({ clientId, ...state.user });
      });
      setUsers(list);
    };
    provider.awareness.on('change', updateUsers);
    updateUsers();

    const updateFiles = () => {
      const list = Array.from(yfiles.keys());
      if (list.length > 0) {
        setFiles(list);
        setOpenTabs((prev) => {
          const kept = prev.filter((f) => list.includes(f));
          return kept.length > 0 ? kept : [list[0]];
        });
        setActiveFile((prev) => (list.includes(prev) ? prev : list[0]));
      }
    };
    yfiles.observe(updateFiles);
    updateFiles();

    const updateOutput = () => {
      if (youtput.size > 0) {
        setOutput({
          stdout: youtput.get('stdout') || '',
          stderr: youtput.get('stderr') || '',
          exitCode: youtput.get('exitCode') ?? null,
          ranBy: youtput.get('ranBy') || '',
          file: youtput.get('file') || '',
        });
        setShowConsole(true);
      }
    };
    youtput.observe(updateOutput);
    updateOutput();

    const handleSync = (isSynced) => {
      if (isSynced && yfiles.size === 0) {
        ydoc.transact(() => {
          yfiles.set('main.js', true);
          ydoc.getText('file:main.js').insert(0, STARTER_CODE.javascript || '');
        });
      }
    };
    provider.once('sync', handleSync);

    const cursorDisposable = editor.onDidChangeCursorPosition((e) => {
      setCursorPos({
        lineNumber: e.position.lineNumber,
        column: e.position.column,
      });
    });

    setEditorReady(true);

    cleanupRef.current = () => {
      cursorDisposable.dispose();
      provider.off('sync', handleSync);
      provider.off('status', handleStatus);
      provider.awareness.off('change', updateUsers);
      yfiles.unobserve(updateFiles);
      youtput.unobserve(updateOutput);
      bindingRef.current?.destroy();
      bindingRef.current = null;
      monacoRef.current?.editor.getModels().forEach((m) => m.dispose());
      ydocRef.current = null;
      yfilesRef.current = null;
      youtputRef.current = null;
      providerRef.current = null;
      editorRef.current = null;
      provider.destroy();
      ydoc.destroy();
    };
  }

  function openFile(file) {
    setOpenTabs((prev) => (prev.includes(file) ? prev : [...prev, file]));
    setActiveFile(file);
  }

  function closeTab(fileToClose, e) {
    e.stopPropagation();
    setOpenTabs((prev) => {
      const next = prev.filter((f) => f !== fileToClose);
      if (fileToClose === activeFile) {
        const closedIndex = prev.indexOf(fileToClose);
        const fallback = next[closedIndex] || next[closedIndex - 1] || null;
        setActiveFile(fallback);
      }
      return next;
    });
  }

  function handleAddUntitled() {
    const ydoc = ydocRef.current;
    const yfiles = yfilesRef.current;
    if (!ydoc || !yfiles) return;

    let i = 1;
    let filename = `untitled-${i}`;
    while (yfiles.has(filename)) {
      i += 1;
      filename = `untitled-${i}`;
    }

    ydoc.transact(() => {
      yfiles.set(filename, true);
    });

    openFile(filename);
  }

  async function handleUploadFiles(e) {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';

    const ydoc = ydocRef.current;
    const yfiles = yfilesRef.current;
    if (!selected.length || !ydoc || !yfiles) return;

    setFileError('');
    const errors = [];
    let lastOpened = null;

    for (const file of selected) {
      if (file.size > MAX_UPLOAD_BYTES) {
        errors.push(`Skipped ${file.name} (max 500 KB).`);
        continue;
      }

      const text = (await file.text()).replace(/\r\n?/g, '\n');
      let filename = file.name;

      if (yfiles.has(filename)) {
        const dot = filename.lastIndexOf('.');
        const base = dot > 0 ? filename.slice(0, dot) : filename;
        const ext = dot > 0 ? filename.slice(dot) : '';
        let i = 1;
        while (yfiles.has(`${base}-${i}${ext}`)) {
          i += 1;
        }
        filename = `${base}-${i}${ext}`;
      }

      ydoc.transact(() => {
        yfiles.set(filename, true);
        if (text) {
          ydoc.getText(`file:${filename}`).insert(0, text);
        }
      });

      lastOpened = filename;
    }

    if (lastOpened) openFile(lastOpened);
    if (errors.length > 0) setFileError(errors.join(' '));
  }

  function handleAddFile(e) {
    e.preventDefault();
    setFileError('');

    const trimmed = newFileName.trim();
    if (!trimmed) return;

    const ydoc = ydocRef.current;
    const yfiles = yfilesRef.current;
    if (!ydoc || !yfiles) return;

    if (yfiles.has(trimmed)) {
      setFileError('File already exists');
      openFile(trimmed);
      return;
    }

    const lang = getLangFromFilename(trimmed);
    const starter = STARTER_CODE[lang.value] || '';

    ydoc.transact(() => {
      yfiles.set(trimmed, true);
      if (starter) {
        ydoc.getText(`file:${trimmed}`).insert(0, starter);
      }
    });

    setNewFileName('');
    openFile(trimmed);
  }

  function handleDeleteFile(fileToDelete) {
    if (files.length <= 1) return;

    const ydoc = ydocRef.current;
    const yfiles = yfilesRef.current;
    const monaco = monacoRef.current;
    if (!ydoc || !yfiles) return;

    if (fileToDelete === activeFile) {
      bindingRef.current?.destroy();
      bindingRef.current = null;
    }

    ydoc.transact(() => {
      yfiles.delete(fileToDelete);
      const ytext = ydoc.getText(`file:${fileToDelete}`);
      if (ytext.length > 0) ytext.delete(0, ytext.length);
    });

    if (monaco) {
      const uri = monaco.Uri.parse(`file:///${fileToDelete}`);
      monaco.editor.getModel(uri)?.dispose();
    }
  }

  async function handleRun() {
    if (!activeFile) return;
    const lang = getLangFromFilename(activeFile).value;
    if (!RUNNABLE.has(lang) || running) return;

    setRunning(true);
    setShowConsole(true);
    try {
      const res = await fetch(`${API_URL}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: lang,
          filename: activeFile,
          code: editorRef.current?.getValue() || '',
          stdin,
        }),
      });
      const data = await res.json();
      const result = {
        stdout: data.stdout || '',
        stderr: data.stderr || data.error || '',
        exitCode: data.exitCode ?? (res.ok ? 0 : 1),
        ranBy: name,
        file: activeFile,
      };

      ydocRef.current?.transact(() => {
        Object.entries(result).forEach(([k, v]) => youtputRef.current?.set(k, v));
      });
    } catch {
      setOutput({
        stdout: '',
        stderr: 'Could not reach server to run code.',
        exitCode: 1,
        ranBy: name,
        file: activeFile,
      });
    } finally {
      setRunning(false);
    }
  }

  function copyText(field, value) {
    navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(''), 1500);
  }

  function handleDownload() {
    if (!activeFile) return;
    const code = editorRef.current?.getValue() || '';
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleLeave() {
    cleanupRef.current?.();
    cleanupRef.current = null;
    onLeave();
  }

  const activeLang = activeFile
    ? getLangFromFilename(activeFile)
    : { label: 'None', value: 'plaintext' };

  return (
    <div className="editor-page">
      <header className="topbar">
        <span className="topbar-brand">&lt;/&gt; CollabCode</span>
        <button className="leave-btn" onClick={handleLeave}>
          Leave Room
        </button>
      </header>

      <div className="editor-body">
        <aside className="sidebar">
          <div className="sidebar-section">
            <span className="sidebar-label">Server</span>
            <div className="status-row">
              <span className={`status-dot ${status}`} />
              <span>
                {status === 'connected'
                  ? 'Connected to server'
                  : status === 'connecting'
                  ? 'Connecting...'
                  : 'Disconnected'}
              </span>
            </div>
          </div>

          <div className="sidebar-section">
            <span className="sidebar-label">Room Code</span>
            <div className="info-box">
              <code>{roomId}</code>
              <button
                type="button"
                className="mini-btn"
                onClick={() => copyText('room', roomId)}
              >
                {copiedField === 'room' ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="sidebar-section">
            <span className="sidebar-label">Passcode</span>
            <div className="info-box">
              <code>{showPasscode ? passcode : '••••••••'}</code>
              <div className="info-actions">
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => setShowPasscode((prev) => !prev)}
                >
                  {showPasscode ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => copyText('pass', passcode)}
                >
                  {copiedField === 'pass' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          </div>

          <div className="sidebar-section">
            <div className="section-header">
              <span className="sidebar-label">Files ({files.length})</span>
              <div className="section-actions">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={ACCEPTED_EXTENSIONS}
                  style={{ display: 'none' }}
                  onChange={handleUploadFiles}
                />
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Upload
                </button>
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => setManageFiles((prev) => !prev)}
                >
                  {manageFiles ? 'Done' : 'Manage'}
                </button>
              </div>
            </div>

            <form onSubmit={handleAddFile} className="add-file-form">
              <input
                placeholder="e.g. main.cpp"
                value={newFileName}
                onChange={(e) => {
                  setNewFileName(e.target.value);
                  setFileError('');
                }}
              />
              <button type="submit" className="mini-btn">
                + Add
              </button>
            </form>
            {fileError && <span className="file-error">{fileError}</span>}

            <ul className="file-list">
              {files.map((file) => (
                <li key={file} className="file-row">
                  <button
                    type="button"
                    className={`file-item ${file === activeFile ? 'active' : ''}`}
                    onClick={() => openFile(file)}
                  >
                    <span className="file-name">{file}</span>
                    {!manageFiles && (
                      <span className="file-lang">
                        {getLangFromFilename(file).label}
                      </span>
                    )}
                  </button>

                  {manageFiles && (
                    <button
                      type="button"
                      className="delete-file-btn"
                      disabled={files.length <= 1}
                      title={
                        files.length <= 1
                          ? 'At least one file is required'
                          : `Delete ${file}`
                      }
                      onClick={() => handleDeleteFile(file)}
                    >
                      Delete
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="sidebar-section">
            <span className="sidebar-label">Users ({users.length})</span>
            <ul className="sidebar-users">
              {users.map((u) => (
                <li key={u.clientId} className="sidebar-user">
                  <span className="dot" style={{ backgroundColor: u.color }} />
                  <span className="user-name">{u.name}</span>
                  {u.clientId === myClientId && <span className="you-tag">(You)</span>}
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <main className="editor-main">
          <div className="editor-tabbar">
            <div
              className="tabs-scroll"
              onWheel={(e) => {
                if (e.deltaY !== 0) {
                  e.currentTarget.scrollLeft += e.deltaY;
                }
              }}
            >
              {openTabs.map((file) => (
                <div
                  key={file}
                  role="tab"
                  className={`editor-tab ${file === activeFile ? 'active' : ''}`}
                  onClick={() => setActiveFile(file)}
                >
                  <span className="tab-dot" />
                  <span className="tab-title">{file}</span>
                  <button
                    type="button"
                    className="tab-close"
                    title={`Close ${file}`}
                    onClick={(e) => closeTab(file, e)}
                  >
                    ×
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="add-tab-btn"
                title="New untitled file"
                onClick={handleAddUntitled}
              >
                +
              </button>
            </div>

            <div className="editor-actions">
              <button
                type="button"
                className="run-btn"
                disabled={running || !activeFile || !RUNNABLE.has(activeLang.value)}
                onClick={handleRun}
              >
                {running ? 'Running...' : '▶ Run'}
              </button>
              <button
                type="button"
                className="mini-btn"
                onClick={() => setFontSize((s) => Math.max(11, s - 1))}
              >
                A-
              </button>
              <span className="font-label">{fontSize}px</span>
              <button
                type="button"
                className="mini-btn"
                onClick={() => setFontSize((s) => Math.min(24, s + 1))}
              >
                A+
              </button>
              <button
                type="button"
                className="mini-btn"
                disabled={!activeFile}
                onClick={() => copyText('code', editorRef.current?.getValue() || '')}
              >
                {copiedField === 'code' ? 'Copied' : 'Copy Code'}
              </button>
              <button
                type="button"
                className="mini-btn"
                disabled={!activeFile}
                onClick={handleDownload}
              >
                Download
              </button>
            </div>
          </div>

          <div className="editor-canvas">
            {!activeFile && (
              <div className="empty-editor">
                Select a file from the sidebar to open it in a tab.
              </div>
            )}
            <Editor
              height="100%"
              language={activeLang.value}
              theme="collab-dark"
              beforeMount={handleBeforeMount}
              onMount={handleEditorMount}
              options={{
                fontSize,
                padding: { top: 22, bottom: 14 },
                minimap: { enabled: true },
                smoothScrolling: true,
                cursorBlinking: 'smooth',
                cursorSmoothCaretAnimation: 'on',
                scrollBeyondLastLine: false,
                bracketPairColorization: { enabled: true },
              }}
            />
          </div>

          {showConsole && (
            <div className="output-panel">
              <div className="output-header">
                <span>
                  Output{output.file ? ` — ${output.file}` : ''}
                  {output.ranBy ? ` (ran by ${output.ranBy})` : ''}
                </span>
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => setShowConsole(false)}
                >
                  Close
                </button>
              </div>
              <div className="output-body">
                <textarea
                  className="stdin-box"
                  placeholder="Optional stdin input..."
                  value={stdin}
                  onChange={(e) => setStdin(e.target.value)}
                />
                <pre className="output-pre">
                  {output.stdout}
                  {output.stderr && <span className="output-err">{output.stderr}</span>}
                  {!output.stdout && !output.stderr && 'No output yet.'}
                </pre>
              </div>
            </div>
          )}

          <footer className="editor-statusbar">
            <span>Ln {cursorPos.lineNumber}, Col {cursorPos.column}</span>
            <span>Spaces: 2</span>
            <span>UTF-8</span>
            <span className="status-lang">{activeLang.label}</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
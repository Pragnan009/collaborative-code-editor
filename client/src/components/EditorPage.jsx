import { useState, useRef, useEffect } from 'react';
import Editor from '@monaco-editor/react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { MonacoBinding } from 'y-monaco';
import { STARTER_CODE } from '../starterCode.js';

const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:1234';
const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];
const LANGUAGES = [
  { label: 'JavaScript', value: 'javascript', ext: 'js' },
  { label: 'TypeScript', value: 'typescript', ext: 'ts' },
  { label: 'Python', value: 'python', ext: 'py' },
  { label: 'C', value: 'c', ext: 'c' },
  { label: 'C++', value: 'cpp', ext: 'cpp' },
  { label: 'HTML', value: 'html', ext: 'html' },
  { label: 'CSS', value: 'css', ext: 'css' },
  { label: 'JSON', value: 'json', ext: 'json' },
];

export default function EditorPage({ name, roomId, passcode, onLeave }) {
  const [users, setUsers] = useState([]);
  const [language, setLanguage] = useState('javascript');
  const [status, setStatus] = useState('connecting');
  const [myClientId, setMyClientId] = useState(null);
  const [showPasscode, setShowPasscode] = useState(false);
  const [copiedField, setCopiedField] = useState('');
  const [fontSize, setFontSize] = useState(14);
  const [cursorPos, setCursorPos] = useState({ lineNumber: 1, column: 1 });

  const cleanupRef = useRef(null);
  const ytextRef = useRef(null);
  const ymetaRef = useRef(null);
  const editorRef = useRef(null);
  const monacoRef = useRef(null);

  useEffect(() => {
    return () => cleanupRef.current?.();
  }, []);

  useEffect(() => {
    const monaco = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (monaco && model && language !== 'javascript' && language !== 'typescript') {
      monaco.editor.setModelMarkers(model, 'javascript', []);
      monaco.editor.setModelMarkers(model, 'typescript', []);
    }
  }, [language]);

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
    const ytext = ydoc.getText('monaco');
    const ymeta = ydoc.getMap('meta');

    ytextRef.current = ytext;
    ymetaRef.current = ymeta;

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

    const updateLanguage = () => {
      const syncedLang = ymeta.get('language');
      if (syncedLang) setLanguage(syncedLang);
    };
    ymeta.observe(updateLanguage);
    updateLanguage();

    const handleSync = (isSynced) => {
      if (isSynced && ytext.length === 0) {
        const initialLang = ymeta.get('language') || 'javascript';
        ytext.insert(0, STARTER_CODE[initialLang] || '');
      }
    };
    provider.once('sync', handleSync);

    const cursorDisposable = editor.onDidChangeCursorPosition((e) => {
      setCursorPos({
        lineNumber: e.position.lineNumber,
        column: e.position.column,
      });
    });

    const model = editor.getModel();
    model.setEOL(0);

    const binding = new MonacoBinding(
      ytext,
      model,
      new Set([editor]),
      provider.awareness
    );

    cleanupRef.current = () => {
      cursorDisposable.dispose();
      provider.off('sync', handleSync);
      provider.off('status', handleStatus);
      provider.awareness.off('change', updateUsers);
      ymeta.unobserve(updateLanguage);
      ytextRef.current = null;
      ymetaRef.current = null;
      editorRef.current = null;
      binding.destroy();
      provider.destroy();
      ydoc.destroy();
    };
  }

  function applyStarterCode(targetLang) {
    const editor = editorRef.current;
    if (!editor) return;
    const model = editor.getModel();
    editor.executeEdits('starter-code', [
      {
        range: model.getFullModelRange(),
        text: STARTER_CODE[targetLang] || '',
      },
    ]);
  }

  function handleLanguageChange(e) {
    const nextLang = e.target.value;
    const ytext = ytextRef.current;

    if (ytext) {
      const current = ytext.toString().replace(/\r\n/g, '\n').trim();
      const isStarter =
        current === '' ||
        Object.values(STARTER_CODE).some((code) => code.trim() === current);

      if (isStarter) {
        applyStarterCode(nextLang);
      }
    }

    setLanguage(nextLang);
    ymetaRef.current?.set('language', nextLang);
  }

  function copyText(field, value) {
    navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(''), 1500);
  }

  function handleDownload() {
    const code = editorRef.current?.getValue() || '';
    const langObj = LANGUAGES.find((l) => l.value === language) || LANGUAGES[0];
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `main.${langObj.ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleLeave() {
    cleanupRef.current?.();
    cleanupRef.current = null;
    onLeave();
  }

  const activeLang = LANGUAGES.find((l) => l.value === language) || LANGUAGES[0];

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
            <span className="sidebar-label">Language</span>
            <select
              className="sidebar-select"
              value={language}
              onChange={handleLanguageChange}
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>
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
            <div className="editor-tab">
              <span className="tab-dot" />
              <span>main.{activeLang.ext}</span>
            </div>

            <div className="editor-actions">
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
                onClick={() => applyStarterCode(language)}
              >
                Reset Starter
              </button>
              <button
                type="button"
                className="mini-btn"
                onClick={() => copyText('code', editorRef.current?.getValue() || '')}
              >
                {copiedField === 'code' ? 'Copied' : 'Copy Code'}
              </button>
              <button type="button" className="mini-btn" onClick={handleDownload}>
                Download
              </button>
            </div>
          </div>

          <div className="editor-canvas">
            <Editor
              height="100%"
              language={language}
              theme="collab-dark"
              beforeMount={handleBeforeMount}
              onMount={handleEditorMount}
              options={{
                fontSize,
                padding: { top: 14, bottom: 14 },
                minimap: { enabled: true },
                smoothScrolling: true,
                cursorBlinking: 'smooth',
                cursorSmoothCaretAnimation: 'on',
                scrollBeyondLastLine: false,
                bracketPairColorization: { enabled: true },
              }}
            />
          </div>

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
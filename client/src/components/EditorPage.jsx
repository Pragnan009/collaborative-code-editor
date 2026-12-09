import { useState, useRef, useEffect } from 'react';
import Editor from '@monaco-editor/react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { MonacoBinding } from 'y-monaco';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];
const LANGUAGES = [
  { label: 'JavaScript', value: 'javascript' },
  { label: 'TypeScript', value: 'typescript' },
  { label: 'Python', value: 'python' },
  { label: 'C', value: 'c' },
  { label: 'C++', value: 'cpp' },
  { label: 'HTML', value: 'html' },
  { label: 'CSS', value: 'css' },
  { label: 'JSON', value: 'json' },
];

export default function EditorPage({ name, roomId, onLeave }) {
  const [users, setUsers] = useState([]);
  const [language, setLanguage] = useState('javascript');

  const cleanupRef = useRef(null);
  const ymetaRef = useRef(null);

  useEffect(() => {
    return () => cleanupRef.current?.();
  }, []);

  function handleEditorMount(editor) {
    const ydoc = new Y.Doc();
    const provider = new WebsocketProvider('ws://localhost:1234', roomId, ydoc);
    const ytext = ydoc.getText('monaco');
    const ymeta = ydoc.getMap('meta');
    ymetaRef.current = ymeta;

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

    const binding = new MonacoBinding(
      ytext,
      editor.getModel(),
      new Set([editor]),
      provider.awareness
    );

    cleanupRef.current = () => {
      provider.awareness.off('change', updateUsers);
      ymeta.unobserve(updateLanguage);
      ymetaRef.current = null;
      binding.destroy();
      provider.destroy();
      ydoc.destroy();
    };
  }

  function handleLanguageChange(e) {
    const nextLang = e.target.value;
    setLanguage(nextLang);
    ymetaRef.current?.set('language', nextLang);
  }

  function handleLeave() {
    cleanupRef.current?.();
    cleanupRef.current = null;
    onLeave();
  }

  return (
    <div className="editor-page">
      <header className="topbar">
        <span>Room: <strong>{roomId}</strong></span>

        <select value={language} onChange={handleLanguageChange}>
          {LANGUAGES.map((lang) => (
            <option key={lang.value} value={lang.value}>
              {lang.label}
            </option>
          ))}
        </select>

        <div className="user-list">
          {users.map((u) => (
            <span key={u.clientId} className="user-badge" style={{ borderColor: u.color }}>
              <span className="dot" style={{ backgroundColor: u.color }} />
              {u.name}
            </span>
          ))}
        </div>

        <button onClick={handleLeave}>Leave Room</button>
      </header>

      <Editor
        height="calc(100vh - 48px)"
        language={language}
        theme="vs-dark"
        onMount={handleEditorMount}
      />
    </div>
  );
}

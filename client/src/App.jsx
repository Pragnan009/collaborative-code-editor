import { useState } from 'react';
import LoginPage from './components/LoginPage.jsx';
import EditorPage from './components/EditorPage.jsx';
import './App.css';

const SESSION_KEY = 'collabcode_session';

function loadSession() {
  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [session, setSession] = useState(loadSession);

  function handleJoin(data) {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
    } catch {
      // ignore storage errors
    }
    setSession(data);
  }

  function handleLeave() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore storage errors
    }
    setSession(null);
  }

  if (!session) {
    return <LoginPage onJoin={handleJoin} />;
  }

  return (
    <EditorPage
      name={session.name}
      roomId={session.roomId}
      passcode={session.passcode}
      onLeave={handleLeave}
    />
  );
}
import { useState } from 'react';
import LoginPage from './components/LoginPage.jsx';
import EditorPage from './components/EditorPage.jsx';
import './App.css';

export default function App() {
  const [session, setSession] = useState(null);

  if (!session) {
    return <LoginPage onJoin={(data) => setSession(data)} />;
  }

  return (
    <EditorPage
      name={session.name}
      roomId={session.roomId}
      passcode={session.passcode}
      onLeave={() => setSession(null)}
    />
  );
}

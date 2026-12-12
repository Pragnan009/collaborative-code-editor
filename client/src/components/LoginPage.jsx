import { useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:1234';

export default function LoginPage({ onJoin }) {
  const [name, setName] = useState('');
  const [roomId, setRoomId] = useState('');
  const [passcode, setPasscode] = useState('');
  const [mode, setMode] = useState('create');
  const [showPasscode, setShowPasscode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function generateRoomId() {
    setRoomId(Math.random().toString(36).substring(2, 10));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);

    const trimmedRoom = roomId.trim();

    try {
      const res = await fetch(`${API_URL}/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: trimmedRoom, passcode }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not enter room');
        return;
      }

      onJoin({ name: name.trim(), roomId: trimmedRoom, passcode });
    } catch {
      setError('Cannot reach server. Is server.js running?');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-header">
          <div className="brand-badge">&lt;/&gt;</div>
          <h1>CollabCode</h1>
          <p>Real-time collaborative rooms with Monaco &amp; Yjs</p>
        </div>

        <div className="segmented-control">
          <button
            type="button"
            className={mode === 'create' ? 'active' : ''}
            onClick={() => { setMode('create'); setError(''); }}
          >
            Create Room
          </button>
          <button
            type="button"
            className={mode === 'join' ? 'active' : ''}
            onClick={() => { setMode('join'); setError(''); }}
          >
            Join Room
          </button>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="field">
            <label>Display Name</label>
            <input
              placeholder="e.g. Alex"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label>Room ID</label>
            <div className="input-row">
              <input
                placeholder="e.g. team-sync"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                required
              />
              {mode === 'create' && (
                <button type="button" className="ghost-btn" onClick={generateRoomId}>
                  Generate
                </button>
              )}
            </div>
          </div>

          <div className="field">
            <label>Passcode</label>
            <div className="input-row">
              <input
                type={showPasscode ? 'text' : 'password'}
                placeholder="Enter room passcode"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                required
              />
              <button
                type="button"
                className="ghost-btn"
                onClick={() => setShowPasscode((prev) => !prev)}
              >
                {showPasscode ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {error && <div className="error-banner">{error}</div>}

          <button type="submit" className="primary-btn" disabled={loading}>
            {loading
              ? 'Connecting...'
              : mode === 'create'
              ? 'Create & Enter Room'
              : 'Join Room'}
          </button>
        </form>
      </div>
    </div>
  );
}

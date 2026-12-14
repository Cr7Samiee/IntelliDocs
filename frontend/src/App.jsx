import { useEffect, useState } from "react";

function App() {
  const [backendData, setBackendData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("http://localhost:8000/health")
      .then((response) => response.json())
      .then((data) => {
        setBackendData(data);
        setLoading(false);
      })
      .catch((error) => {
        console.error("Backend connection failed:", error);
        setLoading(false);
      });
  }, []);

  return (
    <div>
      <h1>IntelliDocs</h1>
      <h2>AI-Powered Document Assistant</h2>

      {loading ? (
        <p>Connecting to backend...</p>
      ) : backendData ? (
        <p>Backend Status: {backendData.status}</p>
      ) : (
        <p>Backend connection failed!</p>
      )}
    </div>
  );
}

export default App;
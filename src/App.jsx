import { useEffect, useState } from "react";
import CustomerApp from "./CustomerApp";
import AdminDashboard from "./AdminDashboard";
import Login from "./Login";
import { supabase } from "./services/supabaseClient";

function App() {
  const params = new URLSearchParams(window.location.search);
  const isAdminRoute = params.get("admin") === "true";

  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    async function checkSession() {
      const { data } = await supabase.auth.getSession();

      if (data.session?.user?.email) {
        const email = data.session.user.email.toLowerCase();

        const { data: profile } = await supabase
          .from("app_users")
          .select("*")
          .eq("email", email)
          .eq("is_active", true)
          .limit(1)
          .maybeSingle();

        if (profile) {
          setUser(profile);
        }
      }

      setCheckingSession(false);
    }

    checkSession();
  }, []);

  async function logout() {
    await supabase.auth.signOut();
    setUser(null);
    window.location.href = "/";
  }

  if (checkingSession) {
    return <div style={{ padding: 40 }}>Loading...</div>;
  }

  if (isAdminRoute && !user) {
    return <Login onLogin={setUser} />;
  }

  if (isAdminRoute && user) {
    return (
      <div>
        <AdminDashboard currentUser={user} />

        <button
          onClick={logout}
          style={{
            position: "fixed",
            bottom: 12,
            right: 12,
            padding: "8px 14px",
            borderRadius: 999,
            border: "none",
            background: "#fee2e2",
            color: "#991b1b",
            fontWeight: "bold",
            cursor: "pointer",
            zIndex: 9999
          }}
        >
          Logout
        </button>
      </div>
    );
  }

  return (
    <div>
      <CustomerApp />

      <button
        onClick={() => {
          window.location.href = "/?admin=true";
        }}
        title="Admin Access"
        style={{
          position: "fixed",
          bottom: 12,
          right: 12,
          width: 18,
          height: 18,
          borderRadius: "50%",
          border: "none",
          background: "rgba(0,0,0,0.08)",
          cursor: "pointer",
          zIndex: 9999
        }}
      />
    </div>
  );
}

export default App;
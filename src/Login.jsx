import { useState } from "react";
import { supabase } from "./services/supabaseClient";

const styles = {
  page: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#f4f7f5",
    fontFamily: "Arial",
    padding: 20
  },
  card: {
    background: "#fff",
    padding: 40,
    borderRadius: 24,
    width: "100%",
    maxWidth: 460,
    boxShadow: "0 2px 14px rgba(0,0,0,0.08)"
  },
  logo: {
    textAlign: "center",
    color: "#006b3f",
    marginBottom: 6,
    fontSize: 42
  },
  subtitle: {
    textAlign: "center",
    color: "#64748b",
    marginBottom: 32
  },
  label: {
    fontWeight: "bold",
    marginBottom: 8,
    display: "block"
  },
  input: {
    width: "100%",
    padding: 16,
    borderRadius: 14,
    border: "1px solid #d1d5db",
    marginBottom: 18,
    boxSizing: "border-box"
  },
  button: {
    width: "100%",
    padding: 16,
    background: "#006b3f",
    color: "#fff",
    border: "none",
    borderRadius: 14,
    fontWeight: "bold",
    fontSize: 16,
    cursor: "pointer"
  },
  error: {
    color: "#dc2626",
    marginBottom: 18,
    textAlign: "center",
    fontWeight: "bold"
  }
};

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("SmartRepay123!");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin() {
    setLoading(true);
    setError("");

    const normalizedEmail = email.trim().toLowerCase();

    const { error: authError } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password
    });

    if (authError) {
      setError("Invalid email or password.");
      setLoading(false);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("app_users")
      .select("*")
      .eq("email", normalizedEmail)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    if (profileError || !profile) {
      await supabase.auth.signOut();
      setError("User profile not found or inactive.");
      setLoading(false);
      return;
    }

    onLogin(profile);
    setLoading(false);
  }

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <h1 style={styles.logo}>SMARTREPAY</h1>

        <p style={styles.subtitle}>
          Secure Collections & Settlement Platform
        </p>

        {error && <div style={styles.error}>{error}</div>}

        <label style={styles.label}>Email Address</label>
        <input
          style={styles.input}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="admin@test.com"
        />

        <label style={styles.label}>Password</label>
        <input
          style={styles.input}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
        />

        <button style={styles.button} onClick={handleLogin}>
          {loading ? "Logging in..." : "Login"}
        </button>
      </div>
    </div>
  );
}
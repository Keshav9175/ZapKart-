import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, KeyRound, Mail } from "lucide-react";
import axiosInstance from "../utils/axiosInstance";
import Alert from "../components/Alert.jsx";
import AuthLayout from "../components/AuthLayout.jsx";
import Button from "../components/Button.jsx";
import Input from "../components/Input.jsx";

function Login() {
  // Controlled inputs: React state holds what the user typed.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // error holds a message to show on screen, not just in the console.
  const [error, setError] = useState("");
  // loading disables the button while the request is in flight.
  const [loading, setLoading] = useState(false);

  // navigate lets us send the user to another page in code, after login succeeds.
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    // Stops the browser's default "reload the page" behavior on form submit.
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await axiosInstance.post("/user/login", { email, password });

      // Save the token so axiosInstance's interceptor can attach it to future requests.
      localStorage.setItem("token", res.data.token);

      // Go to the home page after a successful login.
      navigate("/");
    } catch (err) {
      // err.response.data.message is the message your backend controller sends,
      // e.g. "Invalid email or password" or "Please verify your email before logging in".
      setError(err.response?.data?.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to continue shopping."
      footer={
        <>
          New to jamun?{" "}
          <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Email"
          type="email"
          icon={Mail}
          placeholder="you@example.com"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <Input
          label="Password"
          type="password"
          icon={KeyRound}
          placeholder="Your password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm font-medium text-brand-600 hover:text-brand-700">
            Forgot password?
          </Link>
        </div>

        {/* Shows the error message only when one exists */}
        <Alert>{error}</Alert>

        <Button type="submit" fullWidth size="lg" loading={loading}>
          {loading ? "Logging in..." : "Log in"}
          {!loading && <ArrowRight aria-hidden="true" />}
        </Button>
      </form>
    </AuthLayout>
  );
}

export default Login;

import { useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, KeyRound } from "lucide-react";
import axiosInstance from "../utils/axiosInstance";
import Alert from "../components/Alert.jsx";
import AuthLayout from "../components/AuthLayout.jsx";
import Button from "../components/Button.jsx";
import Input from "../components/Input.jsx";

function ResetPassword() {
  // useSearchParams reads the ?key=value part of the current URL.
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      await axiosInstance.post("/user/reset-password", { token, newPassword });
      setSuccess("Password reset! Redirecting to login...");
      setTimeout(() => navigate("/login"), 2000);
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const backToLogin = (
    <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-brand-600 hover:text-brand-700">
      <ArrowLeft className="size-4" aria-hidden="true" />
      Back to login
    </Link>
  );

  // If someone opens this page without a token (typed the URL by hand), there's nothing to do.
  if (!token) {
    return (
      <AuthLayout title="Reset link needed" subtitle="This page needs a reset link from your email." footer={backToLogin}>
        <Button to="/forgot-password" fullWidth size="lg">
          Request a new link
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Set a new password" subtitle="Choose a password you haven't used before." footer={backToLogin}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="New password"
          type="password"
          icon={KeyRound}
          placeholder="New password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
        />

        <Alert>{error}</Alert>
        <Alert variant="success">{success}</Alert>

        <Button type="submit" fullWidth size="lg" loading={loading}>
          {loading ? "Resetting..." : "Reset password"}
        </Button>
      </form>
    </AuthLayout>
  );
}

export default ResetPassword;

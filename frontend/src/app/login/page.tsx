import SettingsButton from "@/components/settings/SettingsButton";
import LoginForm from "./LoginForm";

const Login = ({
  searchParams,
}: {
  searchParams?: { [key: string]: string | string[] | undefined };
}) => {
  const status = searchParams?.status;
  const registrationSubmitted =
    (Array.isArray(status) ? status[0] : status) === "registration-submitted";

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-16">
      <div className="absolute right-4 top-4"><SettingsButton /></div>
      <LoginForm registrationSubmitted={registrationSubmitted}
        passwordChanged={(Array.isArray(status) ? status[0] : status) === "password-changed"} />
    </div>
  );
};

export default Login;

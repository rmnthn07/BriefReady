import Background from "@/components/Background";
import AuthCard from "@/components/AuthCard";

export default function Page() {
  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden">
      <Background />
      <AuthCard />
    </main>
  );
}

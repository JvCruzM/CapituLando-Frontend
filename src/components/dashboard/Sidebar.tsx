"use client";

import Image from "next/image";
import { useState } from "react";
import { useAuthenticatedUser } from "@/components/auth/AuthGuard";
import { useWorkspaceSection } from "./WorkspaceProvider";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BookOpen,
  Users,
  Calendar,
  Globe,
  Feather,
  Target,
  Lightbulb,
  User,
  Settings,
  LogOut,
  Menu,
  X,
} from "lucide-react";

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export function Sidebar({ activeTab, setActiveTab }: SidebarProps) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  const user = useAuthenticatedUser()!;
  const [profile] = useWorkspaceSection<{ name?: string; avatarUrl?: string }>(
    "profile",
    {},
  );
  const [failedAvatar, setFailedAvatar] = useState("");
  const avatar = profile.avatarUrl;
  const showAvatar = avatar && avatar !== failedAvatar;
  const currentProfileName = profile.name || user.displayName || user.username;

  const handleLogout = () => {
    if (typeof window !== "undefined") {
      // Limpa as chaves da sessão de autenticação e perfis
      sessionStorage.removeItem("capitulando_access_token");
      sessionStorage.removeItem("capitulando_user");
      sessionStorage.removeItem("capitulando_active_profile");
      localStorage.removeItem("capitulando_active_profile_id");
      localStorage.removeItem("capitulando_logged_user");
      router.push("/login");
    }
  };

  const menuItems = [
    { id: "painel", label: "Painel Principal", icon: LayoutDashboard },
    { id: "projetos", label: "Projetos / Livros", icon: BookOpen },
    { id: "personagens", label: "Personagens", icon: Users },
    { id: "timeline", label: "Timeline / Cronologia", icon: Calendar },
    { id: "universo", label: "Universo / Mundo", icon: Globe },
    { id: "escrita", label: "Espaço de Escrita", icon: Feather },
    { id: "metas", label: "Metas & Desafios", icon: Target },
    { id: "ideias", label: "Bloco de Ideias", icon: Lightbulb },
    { id: "perfil", label: "Perfil do Autor", icon: User },
    { id: "configuracoes", label: "Configurações", icon: Settings },
  ];

  return (
    <aside className="w-full md:w-64 bg-[#4b1d3f] dark:bg-[#1a1321] text-stone-100 flex flex-col justify-between p-4 md:min-h-screen border-b md:border-b-0 md:border-r border-[#38142f] dark:border-[#382b47] shadow-lg font-sans transition-colors duration-300 shrink-0">
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => {
            setActiveTab("painel");
            setMenuOpen(false);
          }}
          aria-label="CapituLando — Painel Principal"
          className="flex w-full items-center gap-3 rounded-2xl border border-[#f3ccde]/20 bg-[#38142f]/80 p-3 text-left dark:bg-[#221a2b]"
        >
          <Image
            src="/brand/capitulando-logo.png"
            alt=""
            width={48}
            height={48}
            className="h-12 w-12 shrink-0 object-contain"
          />
          <span className="font-serif text-xl font-bold text-white">
            CapituLando
          </span>
        </button>

        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls="dashboard-navigation"
          onClick={() => setMenuOpen((open) => !open)}
          className="flex w-full items-center justify-between rounded-xl border border-[#f3ccde]/20 px-4 py-3 text-xs font-bold md:hidden"
        >
          <span>{menuOpen ? "Fechar menu" : "Abrir menu"}</span>
          {menuOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
        <nav
          id="dashboard-navigation"
          aria-label="Menu principal"
          className={`${menuOpen ? "block" : "hidden"} md:block space-y-1.5`}
        >
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMenuOpen(false);
                }}
                aria-current={isActive ? "page" : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-xs font-bold transition-all duration-200 text-left ${
                  isActive
                    ? "bg-[#fcf8f2] text-[#4b1d3f] shadow-md dark:bg-pink-800 dark:text-white font-extrabold translate-x-1"
                    : "text-stone-200 hover:bg-[#38142f]/60 dark:hover:bg-[#281e33] hover:text-white"
                }`}
              >
                <Icon
                  size={18}
                  className={
                    isActive
                      ? "text-[#4b1d3f] dark:text-white"
                      : "text-pink-200/70 dark:text-stone-400"
                  }
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div
        className={`${menuOpen ? "block mt-4" : "hidden"} md:block space-y-2`}
      >
        <button
          type="button"
          onClick={() => {
            setActiveTab("perfil");
            setMenuOpen(false);
          }}
          aria-label="Ver Perfil do Autor"
          className={`w-full rounded-2xl border p-3.5 text-left shadow-sm transition-colors flex items-center gap-3 ${
            activeTab === "perfil"
              ? "bg-[#fcf8f2] text-[#4b1d3f] border-white dark:bg-pink-800 dark:text-white"
              : "bg-[#38142f]/90 hover:bg-[#38142f] dark:bg-[#221a2b] dark:hover:bg-[#2a2035] border-[#f3ccde]/20 text-white"
          }`}
        >
          <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#4b1d3f]/20 bg-[#f3ccde] font-serif text-lg font-bold text-[#4b1d3f] dark:border-[#382b47]">
            {showAvatar ? (
              <Image
                src={avatar}
                alt={`Foto de ${currentProfileName}`}
                fill
                unoptimized
                sizes="40px"
                className="object-cover"
                onError={() => setFailedAvatar(avatar)}
              />
            ) : (
              currentProfileName.charAt(0).toUpperCase()
            )}
          </span>
          <span className="truncate font-serif text-sm font-bold">
            {currentProfileName}
          </span>
        </button>

        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 p-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-200 hover:text-white border border-red-500/20 rounded-xl text-xs font-bold transition-all"
          title="Trocar de conta"
        >
          <LogOut size={16} />
          <span>Sair / Trocar de Conta</span>
        </button>
      </div>
    </aside>
  );
}

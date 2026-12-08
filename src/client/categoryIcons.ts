import {
  Activity,
  Archive,
  Bot,
  Box,
  BriefcaseBusiness,
  Code2,
  Database,
  Download,
  FileText,
  Gamepad2,
  Home,
  Image as ImageIcon,
  Layers3,
  Network,
  Play,
  Server,
  ShieldCheck,
  Star,
  Wrench,
} from "lucide-react";

export const categoryIconOptions = [
  { id: "Layers3", label: "Lagen" },
  { id: "Play", label: "Media" },
  { id: "Download", label: "Downloads" },
  { id: "FileText", label: "Documenten" },
  { id: "Image", label: "Foto's" },
  { id: "Home", label: "Thuis & automatisering" },
  { id: "ShieldCheck", label: "Beveiliging & identiteit" },
  { id: "Network", label: "Netwerk & beheer" },
  { id: "Activity", label: "Monitoring" },
  { id: "Code2", label: "Ontwikkeling" },
  { id: "Bot", label: "AI & machine learning" },
  { id: "Database", label: "Databases & opslag" },
  { id: "Server", label: "Infrastructuur" },
  { id: "Gamepad2", label: "Games & emulatie" },
  { id: "Wrench", label: "Gereedschap" },
  { id: "Archive", label: "Experimenten & archief" },
  { id: "Star", label: "Favorieten" },
  { id: "BriefcaseBusiness", label: "Werk" },
  { id: "Box", label: "Algemeen" },
] as const;

const categoryIconComponents = {
  Layers3,
  Play,
  Download,
  FileText,
  Image: ImageIcon,
  Home,
  ShieldCheck,
  Network,
  Activity,
  Code2,
  Bot,
  Database,
  Server,
  Gamepad2,
  Wrench,
  Archive,
  Star,
  BriefcaseBusiness,
  Box,
} as const;

export function resolveCategoryIcon(name: string) {
  return (
    categoryIconComponents[name as keyof typeof categoryIconComponents] ??
    Layers3
  );
}

export function nextAvailableCategoryIcon(usedIcons: Iterable<string>) {
  const used = new Set(usedIcons);
  return (
    categoryIconOptions.find((option) => !used.has(option.id))?.id ?? "Layers3"
  );
}

import { resolveCategoryIcon } from "../categoryIcons";

interface CategoryIconProps {
  name: string;
  size?: number;
}

export function CategoryIcon({ name, size = 16 }: CategoryIconProps) {
  const Icon = resolveCategoryIcon(name);
  return <Icon size={size} aria-hidden="true" />;
}

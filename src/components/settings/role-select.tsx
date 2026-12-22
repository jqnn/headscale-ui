"use client";

import { useI18n } from "~/i18n";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import type { Role } from "~/lib/roles";

export function RoleSelect({
  id,
  roles,
  value,
  onChange,
}: {
  id: string;
  roles: Role[];
  value: Role;
  onChange: (role: Role) => void;
}) {
  const { t } = useI18n();
  return (
    <Select value={value} onValueChange={(next) => onChange(next as Role)}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {roles.map((role) => (
          <SelectItem key={role} value={role}>
            {t(`roles.${role}.name`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

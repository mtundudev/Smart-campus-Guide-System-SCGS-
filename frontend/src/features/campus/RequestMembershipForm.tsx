import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import * as campusService from "@/services/campus.service";
import { ApiError } from "@/services/api";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import type { MembershipRole } from "@/types";

/** Self-service membership request (starts PENDING; a campus admin approves). */
export function RequestMembershipForm({ campusId }: { campusId: number }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [role, setRole] = useState<string>("STUDENT");
  const [error, setError] = useState<string | null>(null);

  const roleOptions = [
    { value: "STUDENT", label: t("status.STUDENT") },
    { value: "STAFF", label: t("status.STAFF") },
    { value: "VISITOR", label: t("status.VISITOR") },
  ];

  const mutation = useMutation({
    mutationFn: () => campusService.requestMembership(campusId, role as Exclude<MembershipRole, "CAMPUS_ADMIN">),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["memberships"] });
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : t("campuses.requestFailed")),
  });

  return (
    <div className="space-y-2">
      <Dropdown id={`role-${campusId}`} label={t("campuses.joinAs")} options={roleOptions} value={role} onChange={setRole} />
      {error && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {error}
        </p>
      )}
      <Button size="sm" variant="secondary" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
        {mutation.isPending ? t("campuses.sendingRequest") : t("campuses.requestMembership")}
      </Button>
    </div>
  );
}

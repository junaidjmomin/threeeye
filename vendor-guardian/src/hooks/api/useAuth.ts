import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

interface LoginCredentials {
  email: string;
  password: string;
}

interface UserInfo {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
  is_active: boolean;
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (creds: LoginCredentials) => {
      const res = await api.post("/auth/login", creds);
      localStorage.setItem("thirdeye_token", res.data.access_token);
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["current-user"] });
    },
  });
}

export function useCurrentUser() {
  return useQuery<UserInfo>({
    queryKey: ["current-user"],
    queryFn: () => api.get("/auth/me").then((r) => r.data),
    retry: false,
    enabled: !!localStorage.getItem("thirdeye_token"),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return () => {
    localStorage.removeItem("thirdeye_token");
    qc.clear();
    window.location.href = "/login";
  };
}

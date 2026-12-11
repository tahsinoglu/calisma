// "Claude'a gönder": tahtanın paketi gelen kutusuna (claude_requests + claude-inbox) düşer.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase, type ClaudeRequest } from "./supabase";
import { useWsId } from "./workspace";

const key = (boardId: string) => ["claudeRequests", boardId] as const;

/** Bu tahtanın gönderimleri (en yeni üstte). Açık iş varken sık yoklanır. */
export function useClaudeRequests(boardId: string) {
  return useQuery({
    queryKey: key(boardId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("claude_requests")
        .select("*")
        .eq("board_id", boardId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data as ClaudeRequest[];
    },
    refetchInterval: (q) =>
      (q.state.data as ClaudeRequest[] | undefined)?.some((r) => r.status === "sent" || r.status === "working") ? 30_000 : false,
    refetchOnWindowFocus: true,
  });
}

export function useSendToClaude(boardId: string) {
  const qc = useQueryClient();
  const ws = useWsId();
  return useMutation({
    mutationFn: async (v: {
      projectId: string;
      boardName: string;
      target: string;
      message: string;
      options: Record<string, unknown>;
      zip: Uint8Array;
    }) => {
      const id = crypto.randomUUID();
      const path = `${v.projectId}/${id}.zip`;
      const up = await supabase.storage
        .from("claude-inbox")
        .upload(path, new Blob([v.zip as BlobPart], { type: "application/zip" }), { contentType: "application/zip" });
      if (up.error) throw up.error;
      const { data, error } = await supabase
        .from("claude_requests")
        .insert({
          id,
          workspace_id: ws,
          project_id: v.projectId,
          board_id: boardId,
          board_name: v.boardName,
          target: v.target,
          message: v.message,
          options: v.options,
          package_path: path,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data as ClaudeRequest;
    },
    onSuccess: (r) => qc.setQueryData<ClaudeRequest[]>(key(boardId), (old) => [r, ...(old ?? [])]),
    onSettled: () => qc.invalidateQueries({ queryKey: key(boardId) }),
  });
}

export function useSetClaudeStatus(boardId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "cancelled" | "done" | "sent" }) => {
      const { error } = await supabase.from("claude_requests").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onMutate: ({ id, status }) =>
      qc.setQueryData<ClaudeRequest[]>(key(boardId), (old) => old?.map((r) => (r.id === id ? { ...r, status } : r))),
    onSettled: () => qc.invalidateQueries({ queryKey: key(boardId) }),
  });
}

export const CLAUDE_STATUS_LABEL: Record<ClaudeRequest["status"], string> = {
  sent: "Gönderildi · sırada",
  working: "Claude üzerinde çalışıyor",
  done: "Tamamlandı",
  cancelled: "İptal edildi",
};

const INBOX_API = "https://cdyvutzblzepvwkjcwhg.supabase.co/functions/v1/claude-inbox";

/**
 * Claude oturumuna yapıştırılacak hazır talimat. Pakete özel anahtar yalnız bu paketi açar
 * (Edge Function claude-inbox); kurulum, hesap ya da token gerekmez, yalnız curl.
 */
export function claudePrompt(r: Pick<ClaudeRequest, "id" | "board_name" | "target" | "access_key">): string {
  const dir = `/tmp/musved-${r.id.slice(0, 8)}`;
  const h = `-H "x-inbox-key: ${r.access_key}"`;
  return [
    `musved'den iş paketi geldi: "${r.board_name}" (${r.target}).`,
    "",
    "1) Paketi indir ve aç:",
    `mkdir -p ${dir} && cd ${dir} && curl -sSf ${h} "${INBOX_API}?id=${r.id}" -o paket.zip && (unzip -oq paket.zip || python3 -m zipfile -e paket.zip .)`,
    "",
    "2) Klasördeki notlar.md'yi ve görselleri incele. \"Claude'a not\" ve görevlerdeki istekleri bu depoda uygula, test et, commit'le. Paket dosyalarını depoya ekleme.",
    "",
    "3) Bitince musved'e bildir (tasks: bitirdiğin görevlerin notlar.md'deki kimlikleri):",
    `curl -sSf ${h} -H "Content-Type: application/json" "${INBOX_API}" -d '{"id":"${r.id}","summary":"kısa özet","tasks":["gorev-kimligi"]}'`,
    "",
    "Ağ izni gerekirse cdyvutzblzepvwkjcwhg.supabase.co adresine izin iste.",
  ].join("\n");
}

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { projectsApi } from "@/api/projects";
import { Button } from "./ui/button";
import { NativeSelect } from "./ui/select";

export function GitLabProjectPicker({ companyId, selected, onChange, disabled }: {
  companyId: string; selected: string | null; onChange: (id: string | null) => void; disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState<{ fullName: string; defaultBranch: string } | null>(null);
  const catalog = useQuery({
    queryKey: ["gitlab-project-repositories", companyId, search, page],
    queryFn: () => projectsApi.gitlabRepositoryOptions(companyId, search, page),
    enabled: open,
    retry: false,
  });
  if (selected && selection) return (
    <div className="flex flex-wrap items-center gap-2 py-2 text-sm">
      <span className="min-w-0 break-all">{selection.fullName} · {selection.defaultBranch}</span>
      <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(null)}>Remove GitLab repo</Button>
    </div>
  );
  if (!open) return <Button type="button" variant="outline" className="my-2" disabled={disabled} onClick={() => setOpen(true)}>Add GitLab repo</Button>;
  return (
    <fieldset disabled={disabled} className="flex min-w-0 flex-col gap-2 py-2">
      <legend className="text-sm font-medium">GitLab repositories</legend>
      {catalog.data?.enabled === false
        ? <p role="status" className="text-sm text-muted-foreground">The GitLab catalog is unavailable. Ask an administrator to configure repository access.</p>
        : <>
          <div className="flex gap-2">
            <input type="search" aria-label="Search GitLab repositories" maxLength={100} value={input} onChange={event => setInput(event.target.value)}
              onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); setPage(1); setSearch(input.trim()); } }}
              className="min-w-0 flex-1 rounded-md border border-input px-2 text-sm" />
            <Button type="button" variant="outline" onClick={() => { setPage(1); setSearch(input.trim()); }}>Search</Button>
          </div>
          {catalog.isPending && <p role="status" className="text-sm text-muted-foreground">Loading GitLab repositories…</p>}
          {catalog.isError && <p role="alert" className="text-sm text-destructive">GitLab repositories could not be loaded. Check GitLab access and try again.</p>}
          {catalog.data && <NativeSelect aria-label="GitLab repository" value="" onChange={event => {
            const repo = catalog.data?.repositories.find(item => item.id === event.target.value);
            if (repo) { setSelection(repo); onChange(repo.id); }
          }}>
            <option value="" disabled>{catalog.data.repositories.length ? "Choose a repository" : "No repositories on this page"}</option>
            {catalog.data.repositories.map(repo => <option key={repo.id} value={repo.id}>{repo.fullName} · {repo.defaultBranch}</option>)}
          </NativeSelect>}
          <div className="flex gap-2">
            {page > 1 && <Button type="button" variant="ghost" onClick={() => setPage(value => value - 1)}>Previous page</Button>}
            {catalog.data?.hasNextPage && page < 1000 && <Button type="button" variant="ghost" onClick={() => setPage(value => value + 1)}>Next page</Button>}
          </div>
        </>}
      <Button type="button" variant="ghost" className="self-start" onClick={() => setOpen(false)}>Close GitLab picker</Button>
    </fieldset>
  );
}

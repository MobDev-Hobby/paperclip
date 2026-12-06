import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const git = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", () => ({ execFile: git }));

import { cloneGitlabProject, listGitlabProjects } from "./gitlab-project-repositories.js";

const repository = {
  id: 42, path_with_namespace: "example/platform/collection",
  default_branch: "stable", visibility: "private", archived: false,
};
let directory: string;
let config: { group: string; root: string; tokenFile: string };
const fetchMock = vi.fn();

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "paperclip-gitlab-test-"));
  config = { group: "example", root: directory, tokenFile: path.join(directory, "token") };
  await writeFile(config.tokenFile, "fixture-token", { mode: 0o600 });
  git.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

describe("GitLab project repositories", () => {
  it("lists eligible repositories and does not expose authentication", async () => {
    fetchMock.mockResolvedValue(Response.json([repository, { ...repository, id: 43, path_with_namespace: "outside/project" }]));
    const response = await listGitlabProjects(config, "collection", 2);
    expect(response).toEqual({ repositories: [{ id: "42", fullName: repository.path_with_namespace, defaultBranch: "stable", private: true }], hasNextPage: false });
    const [url, options] = fetchMock.mock.calls[0]!;
    expect(url.pathname).toBe("/api/v4/groups/example/projects");
    expect(url.searchParams.get("page")).toBe("2");
    expect(options.redirect).toBe("error");
  });

  it("uses the connected GitLab user's bearer token for repository reads", async () => {
    fetchMock.mockResolvedValue(Response.json([repository]));
    await listGitlabProjects({ group: config.group, root: directory, oauthToken: "fixture-oauth" }, "", 1);
    const options = fetchMock.mock.calls[0]![1];
    expect(options.headers).toEqual({ Authorization: "Bearer fixture-oauth" });
  });

  it("rechecks the namespace before cloning", async () => {
    fetchMock.mockResolvedValue(Response.json({ ...repository, path_with_namespace: "outside/project" }));
    await expect(cloneGitlabProject(config, "42")).rejects.toThrow("outside the configured project catalog");
    expect(git).not.toHaveBeenCalled();
  });

  it("clones the canonical URL and leaves a workspace without an askpass file", async () => {
    fetchMock.mockResolvedValue(Response.json(repository));
    git.mockImplementation((_command, args, options, callback) => {
      expect(args).toContain("stable");
      expect(args.join(" ")).not.toContain("fixture-token");
      expect(options.env.GIT_TERMINAL_PROMPT).toBe("0");
      callback(null, "");
    });
    const result = await cloneGitlabProject(config, "42");
    expect(result.workspace.repoUrl).toBe("https://gitlab.com/example/platform/collection.git");
    expect(result.workspace.isPrimary).toBe(true);
    await expect(readFile(path.join(path.dirname(result.workspace.cwd), "git-askpass"))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("reports an invalid clone root as a clone error", async () => {
    fetchMock.mockResolvedValue(Response.json(repository));
    await expect(cloneGitlabProject({ ...config, root: config.tokenFile }, "42")).rejects.toThrow("Could not clone");
    expect(git).not.toHaveBeenCalled();
  });

  it("removes a failed clone and does not surface process output", async () => {
    fetchMock.mockResolvedValue(Response.json(repository));
    git.mockImplementation((_command, _args, _options, callback) => callback(new Error("untrusted subprocess diagnostics")));
    await expect(cloneGitlabProject(config, "42")).rejects.toThrow("Could not clone");
    expect(await readdir(directory)).toEqual(["token"]);
  });
});

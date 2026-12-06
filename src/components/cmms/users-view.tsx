import { useEffect, useState } from "react";
import { PageIntro } from "@/components/cmms/bits";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/cmms/bits";
import {
  createUserOnServer,
  generatePasswordOnServer,
  listUsersOnServer,
  resetPasswordOnServer,
  setDisabledOnServer,
  setRoleOnServer,
} from "@/lib/cmms/auth-api";
import { ROLES, roleLabel, type Role } from "@/lib/cmms/permissions";
import { useCmms } from "@/lib/cmms/store";

type Person = { id: string; name: string; email: string; role: Role; disabled: boolean };

export function UsersView() {
  const me = useCmms((s) => s.user);
  const [people, setPeople] = useState<Person[]>([]);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("technician");
  const [freshPassword, setFreshPassword] = useState("");

  async function load() {
    try {
      const rows = await listUsersOnServer();
      setPeople(rows);
      setBlocked("");
    } catch (err) {
      setBlocked(err instanceof Error ? err.message : "You can't manage users.");
    }
  }

  useEffect(() => {
    document.title = "People · Alderline";
    void load();
  }, []);

  if (blocked) {
    return (
      <div>
        <PageIntro
          kicker="People"
          title="Accounts"
          lede="Only an admin can add people or change roles."
        />
        <p
          className="rounded-lg border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger"
          role="alert"
        >
          {blocked}
        </p>
      </div>
    );
  }

  return (
    <div>
      <PageIntro
        kicker="People"
        title="Accounts"
        lede="There is no public sign-up. Add each person, pick a role, and give them a password. They cannot see it again after you leave this page."
      />
      {freshPassword ? (
        <p
          className="mb-4 rounded-lg border border-warn/30 bg-warn-bg px-4 py-3 text-sm text-warn"
          role="status"
        >
          Copy this password now. It will not be shown again:{" "}
          <span className="font-mono text-fg">{freshPassword}</span>
        </p>
      ) : null}
      {error ? (
        <p className="mb-4 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <form
        className="grid gap-3 rounded-lg border border-border bg-surface p-4 shadow-panel md:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          void (async () => {
            try {
              await createUserOnServer({ data: { name, email, password, role } });
              setFreshPassword(password);
              setName("");
              setEmail("");
              setPassword("");
              setError("");
              await load();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not add that person.");
            }
          })();
        }}
      >
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Name</span>
          <input
            className={controlClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="As it should appear on work orders"
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Email</span>
          <input
            className={controlClass}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Password</span>
          <input
            className={controlClass}
            type="text"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Role</span>
          <select
            className={controlClass}
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
          >
            {ROLES.map((item) => (
              <option key={item} value={item}>
                {roleLabel(item)}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2 md:col-span-2">
          <Button type="submit">Add person</Button>
          <Button
            variant="secondary"
            onClick={() => {
              void generatePasswordOnServer().then((result) => setPassword(result.password));
            }}
          >
            Generate password
          </Button>
        </div>
      </form>

      <div className="mt-4 overflow-hidden rounded-lg border border-border bg-surface shadow-panel">
        <ul>
          {people.map((person) => (
            <li
              key={person.id}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 last:border-b-0"
            >
              <div>
                <p className="font-medium">
                  {person.name}
                  {person.disabled ? <span className="text-muted"> · disabled</span> : null}
                </p>
                <p className="text-sm text-muted">{person.email}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor={`role-${person.id}`}>
                  Role for {person.name}
                </label>
                <select
                  id={`role-${person.id}`}
                  className={`${controlClass} w-auto min-w-36`}
                  value={person.role}
                  onChange={(e) => {
                    const next = e.target.value as Role;
                    void setRoleOnServer({ data: { userId: person.id, role: next } })
                      .then(() => load())
                      .catch((err) =>
                        setError(err instanceof Error ? err.message : "Could not change the role."),
                      );
                  }}
                >
                  {ROLES.map((item) => (
                    <option key={item} value={item}>
                      {roleLabel(item)}
                    </option>
                  ))}
                </select>
                <Button
                  variant="secondary"
                  onClick={() => {
                    void (async () => {
                      const generated = await generatePasswordOnServer();
                      await resetPasswordOnServer({
                        data: { userId: person.id, password: generated.password },
                      });
                      setFreshPassword(generated.password);
                      setError("");
                    })().catch((err) =>
                      setError(
                        err instanceof Error ? err.message : "Could not reset the password.",
                      ),
                    );
                  }}
                >
                  Reset password
                </Button>
                {person.id !== me?.id ? (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      void setDisabledOnServer({
                        data: { userId: person.id, disabled: !person.disabled },
                      })
                        .then(() => load())
                        .catch((err) =>
                          setError(
                            err instanceof Error ? err.message : "Could not update that person.",
                          ),
                        );
                    }}
                  >
                    {person.disabled ? "Enable" : "Disable"}
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

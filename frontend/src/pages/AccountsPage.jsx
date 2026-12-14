// Sentriova AI | © 2026 Akula Syam Sunder. All rights reserved. See LICENSE.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge, Empty, ErrorState, Loading, PageHeading, Panel } from "../components/ui";
import { get, messageOf } from "../services/api";

export default function AccountsPage() {
  const [search, setSearch] = useState("");
  const accounts = useQuery({
    queryKey: ["local-accounts"],
    queryFn: () => get("/accounts"),
    refetchInterval: 5000,
  });
  const items = accounts.data?.items ?? [];
  const query = search.trim().toLowerCase();
  const rows = items.filter((item) =>
    `${item.name} ${item.email} ${item.role}`.toLowerCase().includes(query),
  );
  return (
    <>
      <PageHeading title="Users" description="Review registered accounts and their workspace roles." />
      <Panel title="Registered accounts" subtitle={`${items.length} accounts saved locally`}>
        <div className="account-tools">
          <label>
            Search users
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or email" />
          </label>
          <button className="button secondary" onClick={() => accounts.refetch()} disabled={accounts.isFetching}>Refresh</button>
        </div>
        {accounts.isPending ? <Loading /> : accounts.isError ? (
          <ErrorState error={messageOf(accounts.error)} retry={() => accounts.refetch()} />
        ) : rows.length ? (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Registered users table">
            <table>
              <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Registered</th></tr></thead>
              <tbody>
                {rows.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td><td>{item.email}</td>
                    <td><Badge>{item.role === "admin" ? "Admin" : "User"}</Badge></td>
                    <td>{new Date(item.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty title="No matching accounts" description="Try a different name or email." />}
      </Panel>
    </>
  );
}

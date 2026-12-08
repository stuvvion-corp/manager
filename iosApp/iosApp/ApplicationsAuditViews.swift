import SwiftUI

struct ApplicationsView: View {
    @StateObject private var apps = Loader<[AppItem]>()
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text("Catálogo de productos del ecosistema (el backend no expone estado operativo).").font(.footnote).foregroundColor(.secondary)
                StateBox(loading: apps.loading, error: apps.error, empty: apps.data?.isEmpty == true, emptyText: "No hay aplicaciones registradas", retry: { Task { await apps.load("api/v1/applications") } }) {
                    ForEach(apps.data ?? []) { a in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(a.name).font(.headline)
                            Text("\(a.key) · \(a.kind)").font(.caption)
                            Text(statusLabel(a.status)).font(.caption2)
                        }.card()
                    }
                }
            }.padding()
        }
        .navigationTitle("Aplicaciones")
        .task { await apps.load("api/v1/applications") }
    }
}

// El backend solo filtra por organizationId; filtros por actor/acción/período: PENDIENTE_BACKEND.
struct AuditView: View {
    @State private var org: Organization?
    @StateObject private var list = PagedLoader<AuditEvent>()
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                OrgPicker(selection: $org, allLabel: "Todos los clientes")
                StateBox(loading: list.loading, error: list.error, empty: list.items.isEmpty, emptyText: "Sin eventos de auditoría", retry: { Task { await reload() } }) {
                    ForEach(list.items) { e in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(e.action).font(.subheadline.bold())
                            Text("\(dateTime(e.occurredAt)) · \(e.actorId) (\(e.actorType ?? ""))").font(.caption)
                            Text("\(e.targetType ?? "") \(e.targetId ?? "")").font(.caption)
                            Text(statusLabel(e.outcome)).font(.caption2)
                        }.card()
                    }
                    LoadMoreButton(loader: list)
                }
            }.padding()
        }
        .navigationTitle("Auditoría")
        .task(id: org?.id) { await reload() }
    }
    private func reload() async { await list.reload("api/v1/audit-events", query: ["organizationId": org?.id]) }
}

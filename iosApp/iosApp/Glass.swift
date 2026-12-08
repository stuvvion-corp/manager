import SwiftUI

// Liquid Glass (guía iOS/iPadOS 27). En iOS 26+ usa `glassEffect` nativo; antes, material translúcido con borde de luz.

struct AmbientBackground: View {
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let dark = scheme == .dark
        ZStack {
            (dark ? Color(red: 0.08, green: 0.07, blue: 0.12) : Color(red: 0.96, green: 0.95, blue: 0.99))
            GeometryReader { g in
                Circle().fill(dark ? Color(red: 0.39, green: 0.18, blue: 0.82).opacity(0.5) : Color(red: 0.79, green: 0.70, blue: 1).opacity(0.75))
                    .frame(width: g.size.width * 0.9).blur(radius: 80).offset(x: -g.size.width * 0.3, y: -g.size.height * 0.08)
                Circle().fill(dark ? Color(red: 0.76, green: 0.23, blue: 0.35).opacity(0.45) : Color(red: 1, green: 0.72, blue: 0.69).opacity(0.65))
                    .frame(width: g.size.width * 0.8).blur(radius: 80).offset(x: g.size.width * 0.45, y: g.size.height * 0.30)
                Circle().fill(dark ? Color(red: 0.12, green: 0.5, blue: 0.54).opacity(0.4) : Color(red: 0.65, green: 0.94, blue: 0.89).opacity(0.6))
                    .frame(width: g.size.width * 0.9).blur(radius: 80).offset(x: g.size.width * 0.1, y: g.size.height * 0.78)
            }
        }
        .ignoresSafeArea()
    }
}

extension View {
    /// Superficie de cristal con radio continuo.
    @ViewBuilder func glassSurface(cornerRadius: CGFloat = 28) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            self.glassEffect(.regular, in: .rect(cornerRadius: cornerRadius))
        } else { materialSurface(cornerRadius) }
        #else
        materialSurface(cornerRadius)
        #endif
    }

    private func materialSurface(_ r: CGFloat) -> some View {
        background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: r, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: r, style: .continuous)
                .strokeBorder(LinearGradient(colors: [.white.opacity(0.7), .white.opacity(0.08), .white.opacity(0.5)], startPoint: .topLeading, endPoint: .bottomTrailing), lineWidth: 1))
            .shadow(color: .black.opacity(0.08), radius: 18, y: 10)
    }

    /// Tarjeta de contenido (sustituye al antiguo `card()`).
    func card() -> some View {
        padding(16).frame(maxWidth: .infinity, alignment: .leading).glassSurface()
    }

    /// Botón de cristal; `prominent` tinta con el color de acento.
    @ViewBuilder func glassButton(prominent: Bool = false) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            if prominent { self.buttonStyle(.glassProminent) } else { self.buttonStyle(.glass) }
        } else { fallbackButton(prominent) }
        #else
        fallbackButton(prominent)
        #endif
    }

    @ViewBuilder private func fallbackButton(_ prominent: Bool) -> some View {
        if prominent { self.buttonStyle(.borderedProminent) } else { self.buttonStyle(.bordered) }
    }
}

/// Etiqueta de estado con tono semántico.
struct StatusChip: View {
    let value: String
    var label: String? = nil
    private var tone: Color {
        switch value {
        case "ACTIVE", "PUBLISHED", "PAID", "APPROVED", "RESOLVED", "SUCCESS", "SUCCEEDED": return .green
        case "SUSPENDED", "VOID", "REJECTED", "OPEN", "SEV1", "SEV2", "FAILURE", "FAILED", "REVOKED": return .red
        case "TRIAL", "PAST_DUE", "ISSUED", "PENDING", "ACK", "INVESTIGATING", "SEV3", "REQUESTED", "PENDING_PAYMENT", "MANUAL_REQUIRED": return .orange
        default: return .gray
        }
    }
    var body: some View {
        Text(label ?? statusLabel(value)).font(.caption.weight(.medium)).foregroundStyle(tone)
            .padding(.horizontal, 10).padding(.vertical, 3).background(tone.opacity(0.16), in: Capsule())
    }
}

/// Selector genérico en menú con opción "todos".
struct FilterMenu: View {
    let title: String; let options: [String]; @Binding var selection: String; var allLabel = "Todos"
    var body: some View {
        Menu {
            Button(allLabel) { selection = "" }
            ForEach(options, id: \.self) { o in Button(o) { selection = o } }
        } label: { Label(selection.isEmpty ? title : selection, systemImage: "line.3.horizontal.decrease.circle") }
            .glassButton()
    }
}

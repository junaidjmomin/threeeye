import React from "react";

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback?: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode; fallback?: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[Third Eye ErrorBoundary]", error, info.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return (
        <div
          style={{
            minHeight: "100vh",
            background: "#f3f4f6",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "Inter, system-ui, sans-serif",
            padding: "2rem",
          }}
        >
          <div
            style={{
              maxWidth: 600,
              width: "100%",
              background: "#ffffff",
              border: "1px solid rgba(239,68,68,0.25)",
              borderRadius: 8,
              padding: "2rem",
              boxShadow: "0 12px 28px rgba(31,41,55,0.08)",
            }}
          >
            <h2 style={{ color: "#b91c1c", margin: "0 0 8px", fontSize: 18 }}>
              Render Error
            </h2>
            <p style={{ color: "#6b7280", fontSize: 13, margin: "0 0 16px" }}>
              A component crashed. Check the browser console for details.
            </p>
            <pre
              style={{
                background: "#f9fafb",
                borderRadius: 8,
                padding: "1rem",
                fontSize: 11,
                color: "#b91c1c",
                overflowX: "auto",
                whiteSpace: "pre-wrap",
                wordBreak: "break-all",
                marginBottom: 16,
              }}
            >
              {this.state.error?.message}
            </pre>
            <button
              onClick={this.handleReset}
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                background: "#7c3aed",
                border: "1px solid #7c3aed",
                color: "#ffffff",
                cursor: "pointer",
                fontSize: 13,
                fontFamily: "Inter, system-ui, sans-serif",
              }}
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

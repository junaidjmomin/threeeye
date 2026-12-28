import { render, screen } from "@testing-library/react";
import { CertInClock } from "@/components/CertInClock";

describe("CertInClock", () => {
  it("renders vendor name", () => {
    render(<CertInClock vendorName="Infosys Ltd" remaining="04:32:00" />);
    expect(screen.getByText("Infosys Ltd")).toBeInTheDocument();
  });

  it("renders remaining time", () => {
    render(<CertInClock vendorName="TCS" remaining="02:15:30" />);
    expect(screen.getByText("02:15:30")).toBeInTheDocument();
  });

  it("shows CERT-In label", () => {
    render(<CertInClock vendorName="Wipro" remaining="05:00:00" />);
    expect(screen.getByText(/CERT-In/i)).toBeInTheDocument();
  });

  it("applies urgent styling when under 1 hour remaining", () => {
    const { container } = render(
      <CertInClock vendorName="Vendor" remaining="00:45:00" />
    );
    // The time display should have urgent styling (risk-pulse or text-risk-critical-foreground)
    const timeEl = screen.getByText("00:45:00");
    expect(timeEl.className).toMatch(/risk-pulse|risk-critical/);
  });

  it("does not apply urgent styling when more than 1 hour remains", () => {
    const { container } = render(
      <CertInClock vendorName="Vendor" remaining="03:30:00" />
    );
    const timeEl = screen.getByText("03:30:00");
    expect(timeEl.className).not.toMatch(/risk-critical-foreground/);
  });
});

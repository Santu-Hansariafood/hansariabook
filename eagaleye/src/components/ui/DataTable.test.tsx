// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DataTable, { type DataTableColumn } from "./DataTable";

interface Row {
  id: string;
  name: string;
}

describe("DataTable", () => {
  it("renders a compact row layout for tablet-sized screens", () => {
    const columns: DataTableColumn<Row>[] = [
      { id: "name", header: "Name", render: (row) => row.name },
    ];
    render(
      <DataTable
        columns={columns}
        data={[{ id: "employee-1", name: "Riya Example" }]}
        rowKey={(row) => row.id}
        renderTabletRow={(row) => <span>Employee row: {row.name}</span>}
      />,
    );

    const tabletRows = screen.getByRole("list", {
      name: "Compact table rows",
    });
    expect(tabletRows).toHaveClass("md:block", "lg:hidden");
    expect(within(tabletRows).getByText("Employee row: Riya Example")).toBeInTheDocument();
  });

  it("renders compact mobile rows with a single-line header", () => {
    const columns: DataTableColumn<Row>[] = [
      { id: "name", header: "Name", render: (row) => row.name },
    ];
    render(
      <DataTable
        columns={columns}
        data={[{ id: "employee-1", name: "Riya Example" }]}
        rowKey={(row) => row.id}
        renderMobileRow={(row) => <span>Employee row: {row.name}</span>}
        mobileHeader={<span>Employee</span>}
      />,
    );

    const mobileRows = screen.getByRole("list", { name: "Compact rows" });
    expect(within(mobileRows).getByText("Employee")).toBeInTheDocument();
    expect(
      within(mobileRows).getByText("Employee row: Riya Example"),
    ).toBeInTheDocument();
  });
});

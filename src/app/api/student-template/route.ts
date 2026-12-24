import writeExcelFile from "write-excel-file/node";
import { getCurrentUser } from "@/lib/auth/session";
import { listDepartments } from "@/lib/departments";
import { listHostels } from "@/lib/hostels";
import { IMPORT_COLUMNS } from "@/lib/studentImport";

/** The Excel file the admin fills in, with the allowed blocks, floors and classes. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user?.roles.includes("admin")) return new Response("Not found", { status: 404 });

  const [hostels, departments] = await Promise.all([listHostels(), listDepartments()]);
  const bold = (value: string) => ({ value, fontWeight: "bold" as const });
  const text = (value: string) => ({ value });

  const help = [
    [bold("Column"), bold("Example")],
    ...IMPORT_COLUMNS.map((c) => [text(c.headings[0]!), text(c.example)]),
    [],
    [bold("Hostel Block"), bold("Floors")],
    ...hostels.map((h) => [text(h.name), text((h.floors ?? []).join(", "))]),
    [],
    [bold("Department"), bold("Classes")],
    ...departments.map((d) => [text(d.name), text(d.classes.join(", "))]),
  ];
  const file = await writeExcelFile([
    {
      sheet: "Students",
      data: [IMPORT_COLUMNS.map((c) => bold(c.headings[0]!))],
      columns: IMPORT_COLUMNS.map(() => ({ width: 22 })),
      stickyRowsCount: 1,
    },
    { sheet: "Help", data: help, columns: [{ width: 24 }, { width: 50 }] },
  ]).toBuffer();

  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="outpass-students.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}

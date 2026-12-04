import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupplier, listSuppliers } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";

const supplierSchema = z.object({
  name: z.string().min(1),
  phone: z.string().nullable().optional(),
  contact_person: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export async function GET() {
  const { errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const suppliers = await listSuppliers();
    return NextResponse.json({ suppliers });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load suppliers" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const body = await req.json();
    const parsed = supplierSchema.parse(body);
    const supplier = await createSupplier({
      name: parsed.name.trim(),
      phone: parsed.phone?.trim() || null,
      contact_person: parsed.contact_person?.trim() || null,
      address: parsed.address?.trim() || null,
      notes: parsed.notes?.trim() || null,
    });
    return NextResponse.json({ supplier }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create supplier" },
      { status: 400 }
    );
  }
}

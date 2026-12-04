import { NextResponse } from "next/server";
import { z } from "zod";
import { createCustomer, listCustomers } from "@/lib/repository";

const customerSchema = z.object({
  name: z.string().min(1),
  phone: z.string().nullable().optional(),
  vehicle_no: z.string().nullable().optional(),
  vehicle_type: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  credit_balance: z.coerce.number().min(0).default(0),
});

export async function GET() {
  try {
    const customers = await listCustomers();
    return NextResponse.json({ customers });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load customers" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = customerSchema.parse(body);
    const customer = await createCustomer({
      name: parsed.name.trim(),
      phone: parsed.phone?.trim() || null,
      vehicle_no: parsed.vehicle_no?.trim().toUpperCase() || null,
      vehicle_type: parsed.vehicle_type?.trim() || null,
      notes: parsed.notes?.trim() || null,
      credit_balance: parsed.credit_balance,
    });
    return NextResponse.json({ customer }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create customer" },
      { status: 400 }
    );
  }
}

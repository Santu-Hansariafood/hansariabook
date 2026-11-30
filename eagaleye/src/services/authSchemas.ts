import { z } from "zod";

export const authUserSchema = z.object({
  _id: z.string().min(1),
  tenantId: z.string().optional(),
  name: z.string().min(1),
  email: z.string().email(),
  role: z.enum(["superadmin", "admin", "hr", "employee"]),
  employeeId: z.string().optional(),
  isActive: z.boolean(),
});

export const authSessionDataSchema = z.object({
  token: z.string().min(1),
  user: authUserSchema,
});

export const authSessionResponseSchema = z.object({
  success: z.literal(true),
  data: authSessionDataSchema,
});

export const authUserResponseSchema = z.object({
  success: z.literal(true),
  data: authUserSchema,
});

export const authOtpResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({ message: z.string().min(1) }),
});

export const authDemoCredentialsResponseSchema = z.object({
  success: z.literal(true),
  data: z.array(
    z.object({
      role: z.string().min(1),
      email: z.string().email(),
      password: z.string().optional(),
      otp: z.string().regex(/^\d{6}$/).optional(),
      description: z.string().optional(),
    }),
  ),
});

export const authCompaniesResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    currentTenantId: z.string().optional(),
    items: z.array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
      }),
    ),
  }),
});

export type AuthSessionData = z.infer<typeof authSessionDataSchema>;

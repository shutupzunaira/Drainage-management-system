/** Zod schemas — the same rules the Flask API enforces. */
import { z } from "zod";

export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function collegeEmail(domains: string[]) {
  return z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Enter your college email.")
    .max(120)
    .email("Enter a valid email address.")
    .refine((v) => domains.includes(v.split("@")[1] ?? ""), {
      message: `Use your college email (${domains.map((d) => "@" + d).join(" or ")}).`,
    });
}

export const passwordSchema = z
  .string()
  .regex(PASSWORD_RULE, "Use at least 8 characters with a letter and a number.");

export const loginSchema = z.object({
  email_id: z.string().trim().toLowerCase().min(1, "Enter your email.").email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});
export type LoginValues = z.infer<typeof loginSchema>;

export function registerSchema(domains: string[]) {
  return z
    .object({
      name: z.string().trim().min(2, "Enter your full name.").max(100),
      email_id: collegeEmail(domains),
      department: z.string().trim().max(100).optional(),
      password: passwordSchema,
      confirm: z.string(),
      accept_privacy: z.literal(true, { message: "Please accept the privacy notice." }),
    })
    .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match." });
}
export type RegisterValues = z.infer<ReturnType<typeof registerSchema>>;

export const turbidityValues = ["Clear", "Slightly turbid", "Very turbid"] as const;

export const logFormSchema = z.object({
  colour_abnormal: z.boolean(),
  smell: z.boolean(),
  floating_waste: z.boolean(),
  blockage: z.boolean(),
  stagnation: z.boolean(),
  larvae: z.boolean(),
  ph_value: z
    .number({ message: "Enter the pH value." })
    .min(0, "pH must be between 0 and 14.")
    .max(14, "pH must be between 0 and 14."),
  turbidity: z.enum(turbidityValues, { message: "Choose how clear the water is." }),
  remarks: z.string().trim().max(500, "Keep remarks under 500 characters.").optional(),
  photo: z
    .instanceof(Blob, { message: "Add a photo of the site." })
    .refine((f) => f.size > 0, "Add a photo of the site."),
  original_size: z.number().max(MAX_PHOTO_BYTES, "The original photo must be at most 5 MB."),
});
export type LogFormValues = z.infer<typeof logFormSchema>;

export const siteFormSchema = z.object({
  site_name: z.string().trim().min(2, "Give the site a name.").max(100),
  site_type: z.enum(["Open drain", "Storm water drain", "Manhole", "Sump", "Rainwater pit", "Pond"]),
  location: z.string().trim().min(2, "Describe where it is.").max(200),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export type SiteFormValues = z.infer<typeof siteFormSchema>;

export const userFormSchema = (domains: string[]) =>
  z.object({
    name: z.string().trim().min(2, "Enter a name.").max(100),
    email_id: collegeEmail(domains),
    role: z.enum(["Student", "Staff", "Admin"]),
    department: z.string().trim().max(100).optional(),
    password: passwordSchema,
  });
export type UserFormValues = z.infer<ReturnType<typeof userFormSchema>>;

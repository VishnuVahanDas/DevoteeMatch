"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Input";
import { DevotionalLogo, LotusIcon } from "@/components/DevotionalLogo";
import { ArrowLeft, Upload, X } from "lucide-react";
import { signUp } from "@/lib/auth-client";
import { buildDisplayName } from "@/lib/name";
import { isValidIndianMobile, normalizeIndianMobile } from "@/lib/mobile";

/**
 * Calculate age from a date string (YYYY-MM-DD).
 * Returns null if invalid.
 */
function calculateAge(dobString) {
  if (!dobString) return null;
  const birthDate = new Date(dobString);
  if (isNaN(birthDate.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
}

// Validation schema with age check (must be 18 or older)
const signupSchema = z.object({
  firstName: z.string().min(2, "Please enter your first name"),
  surname: z.string().min(2, "Please enter your surname"),
  email: z.string().email("Please enter a valid email"),
  mobile: z.string().min(1, "Mobile number is required").refine(
    (val) => isValidIndianMobile(val),
    "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9"
  ),
  password: z.string().min(8, "Password must be at least 8 characters"),
  gender: z.enum(["male", "female"], { required_error: "Please select your gender" }),
  dob: z.string().min(1, "Date of birth is required").refine((val) => {
    const age = calculateAge(val);
    return age !== null && age >= 18;
  }, "You must be at least 18 years old to create a profile"),
  location: z.string().min(2, "Please enter your city / area"),
  temple: z.string().optional(),
  ageRangeMin: z.string().default("22"),
  ageRangeMax: z.string().default("35"),
  preferredLocations: z.string().optional(),
  initiatedPreference: z.enum(["any", "initiated", "not-initiated"]).default("any"),
});

function isDuplicateEmailError(error) {
  const code = String(error?.code || error?.body?.code || error?.data?.code || error?.name || "").toUpperCase();
  const message = String(error?.message || error?.body?.message || error?.data?.message || "").toLowerCase();
  const status = Number(error?.status || error?.statusCode || error?.body?.status || 0);

  return (
    code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" ||
    message.includes("already exists") ||
    message.includes("use another email") ||
    (status === 422 && !message.includes("mobile"))
  );
}

function getMobileErrorMessage(error) {
  const message = String(error?.message || error?.body?.message || error?.data?.message || "");
  return message.toLowerCase().includes("mobile") ? message : "";
}

export default function SignupPage() {
  const router = useRouter();
  const [profilePhoto, setProfilePhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      gender: undefined,
      ageRangeMin: "22",
      ageRangeMax: "35",
      initiatedPreference: "any",
    },
  });

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Photo must be smaller than 4MB");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target.result;
      setProfilePhoto(base64);
      setPhotoPreview(base64);
    };
    reader.readAsDataURL(file);
  };

  const removePhoto = () => {
    setProfilePhoto(null);
    setPhotoPreview(null);
  };

  const onSubmit = async (data) => {
    setIsSubmitting(true);

    try {
      const preferences = {
        ageRange: { 
          min: parseInt(data.ageRangeMin) || 22, 
          max: parseInt(data.ageRangeMax) || 35 
        },
        preferredLocations: data.preferredLocations 
          ? data.preferredLocations.split(",").map(s => s.trim()).filter(Boolean) 
          : [],
        initiatedPreference: data.initiatedPreference || "any",
      };

      const fullName = buildDisplayName(data.firstName, data.surname);

      const result = await signUp.email({
        email: data.email,
        password: data.password,
        name: fullName,
        callbackURL: "/login?verified=1",
        gender: data.gender,
        dob: data.dob,
        temple: data.temple || undefined,
        profilePhoto: profilePhoto || undefined,
        preferences,
        // location handled as city
        location: data.location,
        mobile: normalizeIndianMobile(data.mobile),
      });

      if (result.error) {
        const mobileErrorMessage = getMobileErrorMessage(result.error);
        if (mobileErrorMessage) {
          toast.error(mobileErrorMessage);
          return;
        }

        if (isDuplicateEmailError(result.error)) {
          const resendResponse = await fetch("/api/resend-verification", {
            method: "POST",
            headers: {
              "content-type": "application/json",
            },
            body: JSON.stringify({
              email: data.email,
              callbackURL: "/login?verified=1",
            }),
          });

          const resendPayload = await resendResponse.json().catch(() => ({}));

          if (!resendResponse.ok) {
            toast.error(resendPayload.message || "We could not send the verification link right now. Please try again.");
            return;
          }

          if (resendPayload.verified) {
            toast.info(resendPayload.message || "This email is already verified. Please sign in.");
            router.push("/login?verified=1");
          } else {
            toast.success(resendPayload.message || "An account already exists. We sent a verification link to your email.");
            router.push(`/check-email?email=${encodeURIComponent(data.email)}&reason=existing-unverified`);
          }
          return;
        }

        toast.error("Signup failed. Please check your details and try again.");
        return;
      }

      toast.success("Account created. We sent a verification link to your email. Open it to verify your address, then sign in.");
      router.push(`/check-email?email=${encodeURIComponent(data.email)}&reason=signup-created`);
    } catch (err) {
      toast.error("Failed to create profile. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FDF8F0] py-12 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-10">
          <Link href="/">
            <DevotionalLogo />
          </Link>
          <Link href="/login" className="text-sm hover:text-[#9B2335]">Already have an account? Log in</Link>
        </div>

        <div className="text-center mb-10">
          <div className="flex justify-center mb-4">
            <LotusIcon size={36} className="text-[#9B2335]" />
          </div>
          <h1 className="text-4xl font-semibold tracking-tight mb-3">Create Your Sacred Profile</h1>
          <p className="text-[#6B5B4F] max-w-md mx-auto">
            Share your devotional journey with humility. All information is treated with the utmost respect and privacy.
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-10">
          {/* Account Details */}
          <section className="sacred-card p-8 rounded-2xl">
            <h2 className="text-xl font-semibold tracking-tight mb-6 flex items-center gap-2">
              Account Details
            </h2>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <Label>First Name <span className="text-[#9B2335]">*</span></Label>
                <Input {...register("firstName")} placeholder="Your first name" />
                {errors.firstName && <p className="text-xs text-red-600 mt-1">{errors.firstName.message}</p>}
              </div>
              <div>
                <Label>Surname <span className="text-[#9B2335]">*</span></Label>
                <Input {...register("surname")} placeholder="Your surname" />
                {errors.surname && <p className="text-xs text-red-600 mt-1">{errors.surname.message}</p>}
              </div>
              <div>
                <Label>Email Address <span className="text-[#9B2335]">*</span></Label>
                <Input type="email" {...register("email")} placeholder="you@example.com" />
                {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>}
              </div>
              <div>
                <Label>Mobile Number <span className="text-[#9B2335]">*</span></Label>
                <Input type="tel" {...register("mobile")} placeholder="9876543210" />
                {errors.mobile && <p className="text-xs text-red-600 mt-1">{errors.mobile.message}</p>}
              </div>
              <div>
                <Label>Password <span className="text-[#9B2335]">*</span></Label>
                <Input type="password" {...register("password")} placeholder="Minimum 8 characters" />
                {errors.password && <p className="text-xs text-red-600 mt-1">{errors.password.message}</p>}
              </div>
              <div className="md:col-span-2">
                <Label>Gender <span className="text-[#9B2335]">*</span></Label>
                <select 
                  {...register("gender")} 
                  className="sacred-input w-full rounded-xl px-4 py-3 text-[15px]"
                >
                  <option value="">Select...</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
                {errors.gender && <p className="text-xs text-red-600 mt-1">{errors.gender.message}</p>}
              </div>
            </div>
          </section>

          {/* Personal Information */}
          <section className="sacred-card p-8 rounded-2xl">
            <h2 className="text-xl font-semibold tracking-tight mb-6">Personal Information</h2>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <Label>Date of Birth <span className="text-[#9B2335]">*</span></Label>
                <Input type="date" {...register("dob")} />
                {errors.dob && <p className="text-xs text-red-600 mt-1">{errors.dob.message}</p>}
              </div>
              <div>
                <Label>Current City / Location <span className="text-[#9B2335]">*</span></Label>
                <Input {...register("location")} placeholder="Vrindavan, Mayapur, Mumbai..." />
                {errors.location && <p className="text-xs text-red-600 mt-1">{errors.location.message}</p>}
              </div>
              <div className="md:col-span-2">
                <Label>Primary ISKCON Temple / Center</Label>
                <Input {...register("temple")} placeholder="ISKCON Vrindavan, ISKCON Mumbai, etc." />
              </div>
            </div>
          </section>

          {/* Profile Photo */}
          <section className="sacred-card p-8 rounded-2xl">
            <h2 className="text-xl font-semibold tracking-tight mb-2">Profile Photo</h2>
            <p className="text-sm text-[#6B5B4F] mb-6">A clear, respectful photo helps build trust. Stored as base64 for the demo.</p>

            {photoPreview ? (
              <div className="flex flex-col sm:flex-row items-start gap-6">
                <div className="w-32 h-32 rounded-2xl overflow-hidden border border-[#E8DFD0] flex-shrink-0">
                  <img src={photoPreview} alt="Profile preview" className="object-cover w-full h-full" />
                </div>
                <div>
                  <Button type="button" variant="outline" onClick={removePhoto} className="flex items-center gap-2">
                    <X size={16} /> Remove Photo
                  </Button>
                  <p className="text-xs text-[#6B5B4F] mt-3">You can update this later.</p>
                </div>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-[#E8DFD0] rounded-2xl py-10 cursor-pointer hover:border-[#9B2335]/30 transition-colors">
                <Upload className="mb-3 text-[#9B2335]" />
                <span className="font-medium">Click to upload a photo</span>
                <span className="text-xs text-[#6B5B4F] mt-1">JPG or PNG, max 4MB</span>
                <input 
                  type="file" 
                  accept="image/*" 
                  onChange={handlePhotoChange} 
                  className="hidden" 
                />
              </label>
            )}
          </section>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-4">
            <Link href="/" className="flex items-center justify-center sm:justify-start gap-2 text-sm text-[#6B5B4F] hover:text-[#3F2A1E]">
              <ArrowLeft size={16} /> Back to home
            </Link>

            <Button type="submit" variant="primary" size="lg" disabled={isSubmitting}>
              {isSubmitting ? "Creating your profile..." : "Create Sacred Profile"}
            </Button>
          </div>

          <p className="text-center text-xs text-[#6B5B4F] pt-4">
            By creating a profile you agree to treat all information shared with sincerity and respect.
          </p>
        </form>
      </div>
    </div>
  );
}

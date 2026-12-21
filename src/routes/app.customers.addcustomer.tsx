import { ApiErrorAlert } from "@/components/ApiErrorAlert";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { useSafeTimeout } from "@/hooks/useSafeTimeout";
import {
  getApiErrorMessage,
  getApiFieldErrors,
  logClientError,
  normalizeApiError,
} from "@/lib/api-error";
import { asArray } from "@/lib/data";
import {
  create_update_customer,
  customer_list,
  get_coprate_detail,
  scan_id,
  server_post_data,
  server_post_json,
} from "@/services/Serviceconnection";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Check,
  ChevronDown,
  RefreshCw,
  Scan,
  Search,
  Upload,
  User,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/app/customers/addcustomer")({
  component: RouteComponent,
  validateSearch: (search: Record<string, unknown>): { id?: string } => ({
    id: typeof search.id === "string" ? search.id : undefined,
  }),
});

// ─── Types ───────────────────────────────────────────────────────────────────
type CustomerType = "INDIVIDUAL" | "TIE_UP_CORPORATE";
interface Company {
  _id: string;
  name: string;
  gstin?: string;
  billingCycle?: number;
  status?: string;
  phone?: string;
  email?: string;
}

interface Customer {
  _id: string;
  customer_id?: string;
  name: string;
  mobile: string;
  email?: string;
  gender?: string;
  address?: string;
  state?: string;
  stateCode?: string;
  idProofType?: string;
  idProofNumber?: string;
  idProofImage?: string;
  notes?: string;
  customerType?: CustomerType | "CORPORATE";
  companyId?: string;
  company?: Company | null;
}

interface CustomerFormData {
  customerId?: string;
  name: string;
  mobile: string;
  email: string;
  gender: string;
  address: string;
  state: string;
  stateCode: string;
  idProofType: string;
  idProofNumber: string;
  notes: string;
  idProofImage?: File | null;
  customerType: CustomerType;
  companyId: string;
}

type ScannerWorkflowState =
  | "idle"
  | "scanning"
  | "ocr_running"
  | "ocr_success"
  | "scanner_error";

// ─── Constants ───────────────────────────────────────────────────────────────

const genderOptions = ["MALE", "FEMALE", "OTHER"];
const idProofTypes = [
  "AADHAR",
  "NATIONAL_ID",
  "PAN",
  "PASSPORT",
  "DRIVING_LICENSE",
  "VOTER_ID",
  "OTHER",
];

const indianStateCodes: Record<string, string> = {
  "ANDHRA PRADESH": "37",
  "ARUNACHAL PRADESH": "12",
  ASSAM: "18",
  BIHAR: "10",
  CHHATTISGARH: "22",
  GOA: "30",
  GUJARAT: "24",
  HARYANA: "06",
  "HIMACHAL PRADESH": "02",
  JHARKHAND: "20",
  KARNATAKA: "29",
  KERALA: "32",
  "MADHYA PRADESH": "23",
  MAHARASHTRA: "27",
  MANIPUR: "14",
  MEGHALAYA: "17",
  MIZORAM: "15",
  NAGALAND: "13",
  ODISHA: "21",
  PUNJAB: "03",
  RAJASTHAN: "08",
  SIKKIM: "11",
  "TAMIL NADU": "33",
  TELANGANA: "36",
  TRIPURA: "16",
  "UTTAR PRADESH": "09",
  UTTARAKHAND: "05",
  "WEST BENGAL": "19",
  "ANDAMAN AND NICOBAR ISLANDS": "35",
  CHANDIGARH: "04",
  "DADRA AND NAGAR HAVELI AND DAMAN AND DIU": "26",
  DELHI: "07",
  "JAMMU AND KASHMIR": "01",
  LADAKH: "38",
  LAKSHADWEEP: "31",
  PUDUCHERRY: "34",
};

const stateOptions = Object.keys(indianStateCodes).map((key) => ({
  label: key
    .toLowerCase()
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" "),
  value: key,
  code: indianStateCodes[key],
}));

const getStateLabel = (value: string) => {
  const found = stateOptions.find((s) => s.value === value.toUpperCase());
  return found ? found.label : value;
};
const normalizeCustomerType = (type?: string | null): CustomerType => {
  const normalized = String(type || "")
    .trim()
    .toUpperCase();

  return normalized === "CORPORATE" || normalized === "TIE_UP_CORPORATE"
    ? "TIE_UP_CORPORATE"
    : "INDIVIDUAL";
};
const inputBase =
  "w-full px-3.5 py-2.5 text-sm border rounded-xl bg-card transition-all focus:outline-none focus:ring-2 focus:ring-primary/30";
const labelBase =
  "block text-xs font-semibold uppercase tracking-wider mb-1.5 text-foreground";
const grid3 = "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4";

function RouteComponent() {
  const scheduleTimeout = useSafeTimeout();
  const showToast = useCallback(
    (message: string, type: "success" | "error" | "warning" = "success") => {
      setToast({ show: true, message, type });
      scheduleTimeout(
        () => setToast({ show: false, message: "", type: "success" }),
        4000,
        "toast",
      );
    },
    [scheduleTimeout],
  );

  const {
    actionError,
    clearActionError,
    reportActionError,
    runAction,
    isActionPending,
  } = useAsyncAction();
  const startRequest = useLatestRequest();

  const navigate = useNavigate();
  const { id: customerIdFromUrl } = Route.useSearch();
  const isEditMode = Boolean(customerIdFromUrl);

  const [loadingCustomer, setLoadingCustomer] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState("");
  const [toast, setToast] = useState<{
    show: boolean;
    message: string;
    type: "success" | "error" | "warning";
  }>({ show: false, message: "", type: "success" });

  const [formData, setFormData] = useState<CustomerFormData>({
    customerId: "",
    name: "",
    mobile: "",
    email: "",
    gender: "",
    address: "",
    state: "",
    stateCode: "",
    idProofType: "AADHAR",
    idProofNumber: "",
    notes: "",
    idProofImage: null,
    customerType: "INDIVIDUAL",
    companyId: "",
  });

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);

  const [companies, setCompanies] = useState<Company[]>([]);
  const [loadingCompanies, setLoadingCompanies] = useState(false);
  const [isCompanyOpen, setIsCompanyOpen] = useState(false);
  const [companySearch, setCompanySearch] = useState("");
  const [isStateOpen, setIsStateOpen] = useState(false);
  const [stateSearch, setStateSearch] = useState("");

  // Scanner states
  const [activeProofMode, setActiveProofMode] = useState<"SCANNER" | "MANUAL">(
    "SCANNER",
  );
  const [scannerWorkflowState, setScannerWorkflowState] =
    useState<ScannerWorkflowState>("idle");
  const [scannerErrorMsg, setScannerErrorMsg] = useState("");
  const [scannedDocumentBlob, setScannedDocumentBlob] = useState<
    Blob | File | null
  >(null);
  const [scannedImageUrl, setScannedImageUrl] = useState<string | null>(null);

  const [isExistingFromScan, setIsExistingFromScan] = useState(false);
  const [matchedExistingCustomer, setMatchedExistingCustomer] =
    useState<Customer | null>(null);

  const webVideoRef = useRef<HTMLVideoElement | null>(null);
  const webStreamRef = useRef<MediaStream | null>(null);
  const detectionFrameRef = useRef<number | null>(null);
  const openCvRef = useRef<typeof import("@techstark/opencv-js") | null>(null);

  const [isWebCameraOpen, setIsWebCameraOpen] = useState(false);
  const [isDocumentDetected, setIsDocumentDetected] = useState(false);
  const [isCapturingDocument, setIsCapturingDocument] = useState(false);
  const [webCameraError, setWebCameraError] = useState("");
  const [webScanResult, setWebScanResult] = useState<
    "idle" | "success" | "failed"
  >("idle");
  const [isCameraStarting, setIsCameraStarting] = useState(false);

  // ─── Click Outside Listeners ─────────────────────────────────────────────

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest(".state-dropdown-container")) {
        setIsStateOpen(false);
      }
      if (!target.closest(".company-dropdown-container")) {
        setIsCompanyOpen(false);
      }
    };

    if (isStateOpen || isCompanyOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isStateOpen, isCompanyOpen]);

  // ─── Load Companies ──────────────────────────────────────────────────────

  const fetchCompanies = useCallback(async () => {
    const request = startRequest("fetchCompanies");
    clearActionError();

    setLoadingCompanies(true);
    try {
      const branchId = localStorage.getItem("branch-id");
      const res = await server_post_json(
        get_coprate_detail,
        {
          branch_id: branchId,
        },
        { signal: request.signal },
      );
      if (!request.isCurrent()) return;

      if (res?.data?.success) {
        setCompanies(asArray(res.data.data?.companies || res.data.data));
      }
    } catch (e) {
      if (!request.isCurrent()) return;

      if (normalizeApiError(e).kind === "cancelled") return;
      reportActionError(e);

      logClientError("Dashboard operation failed", e);
    } finally {
      if (request.isCurrent()) {
        setLoadingCompanies(false);
      }
    }
  }, [reportActionError, startRequest, clearActionError]);

  // ─── Load Customer For Edit ──────────────────────────────────────────────

  const loadCustomerForEdit = useCallback(
    async (id: string) => {
      const request = startRequest("loadCustomerForEdit");
      clearActionError();

      setLoadingCustomer(true);
      try {
        const branchId = localStorage.getItem("branch-id");
        const res = await server_post_json(
          customer_list,
          {
            branch_id: branchId,
            customer_id: id,
          },
          { signal: request.signal },
        );
        if (!request.isCurrent()) return;

        let customer: Customer | null = null;
        if (res?.data?.success) {
          const data = res.data.data;
          if (data?.customer) {
            customer = data.customer;
          } else if (Array.isArray(data?.customers)) {
            customer =
              data.customers.find(
                (c: Customer) => c._id === id || c.customer_id === id,
              ) || null;
          } else if (data?._id || data?.customer_id) {
            customer = data;
          }
        }

        if (!customer) {
          showToast("Customer data not found", "error");
          return;
        }

        setFormData({
          customerId: customer._id || customer.customer_id || id,
          name: customer.name || "",
          mobile: customer.mobile || "",
          email: customer.email || "",
          gender: customer.gender || "",
          address: customer.address || "",
          state: customer.state || "",
          stateCode: customer.stateCode || "",
          idProofType: customer.idProofType || "AADHAR",
          idProofNumber: customer.idProofNumber || "",
          notes: customer.notes || "",
          idProofImage: null,
          customerType: normalizeCustomerType(customer.customerType),
          companyId:
            (typeof customer.companyId === "string"
              ? customer.companyId
              : customer.company?._id) || "",
        });

        if (customer.idProofImage) {
          setExistingImageUrl(customer.idProofImage);
          setPreviewUrl(customer.idProofImage);
        }

        setActiveProofMode("MANUAL");
      } catch (e) {
        if (!request.isCurrent()) return;

        if (normalizeApiError(e).kind === "cancelled") return;
        reportActionError(e);

        logClientError("Dashboard operation failed", e);
        showToast(
          getApiErrorMessage(
            e,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
        navigate({ to: "/app/customers" });
      } finally {
        if (request.isCurrent()) {
          setLoadingCustomer(false);
        }
      }
    },
    [navigate, reportActionError, startRequest, showToast, clearActionError],
  );

  useEffect(() => {
    fetchCompanies();
    if (customerIdFromUrl) {
      loadCustomerForEdit(customerIdFromUrl);
    }
  }, [customerIdFromUrl, fetchCompanies, loadCustomerForEdit]);

  // ─── OpenCV Document Detection Logic ─────────────────────────────────────

  const getOpenCv = useCallback(async () => {
    if (openCvRef.current) {
      return openCvRef.current;
    }
    const { default: cvModule } = await import("@techstark/opencv-js");
    const cv = await cvModule;
    openCvRef.current = cv;
    return cv;
  }, []);

  const stopDocumentDetection = useCallback(() => {
    if (detectionFrameRef.current !== null) {
      cancelAnimationFrame(detectionFrameRef.current);
      detectionFrameRef.current = null;
    }
  }, []);

  const stopWebCamera = useCallback(() => {
    stopDocumentDetection();

    if (webStreamRef.current) {
      webStreamRef.current.getTracks().forEach((track) => track.stop());
      webStreamRef.current = null;
    }

    if (webVideoRef.current) {
      webVideoRef.current.pause();
      webVideoRef.current.srcObject = null;
    }

    setIsWebCameraOpen(false);
    setIsDocumentDetected(false);
  }, [stopDocumentDetection]);

  const detectAadhaarDocument = useCallback(async () => {
    const video = webVideoRef.current;

    if (
      !video ||
      video.readyState < 2 ||
      !video.videoWidth ||
      !webStreamRef.current
    ) {
      if (webStreamRef.current) {
        detectionFrameRef.current = requestAnimationFrame(
          detectAadhaarDocument,
        );
      }
      return;
    }

    try {
      const cv = await getOpenCv();
      const canvas = document.createElement("canvas");

      const maxWidth = 720;
      const scale = Math.min(1, maxWidth / video.videoWidth);

      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        detectionFrameRef.current = requestAnimationFrame(
          detectAadhaarDocument,
        );
        return;
      }

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const src = cv.imread(canvas);
      const gray = new cv.Mat();
      const blurred = new cv.Mat();
      const edges = new cv.Mat();
      const morphed = new cv.Mat();

      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
      cv.GaussianBlur(
        gray,
        blurred,
        new cv.Size(5, 5),
        0,
        0,
        cv.BORDER_DEFAULT,
      );
      cv.Canny(blurred, edges, 30, 100);

      const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5));
      cv.morphologyEx(edges, morphed, cv.MORPH_CLOSE, kernel);
      kernel.delete();

      const contours = new cv.MatVector();
      const hierarchy = new cv.Mat();

      cv.findContours(
        morphed,
        contours,
        hierarchy,
        cv.RETR_EXTERNAL,
        cv.CHAIN_APPROX_SIMPLE,
      );

      const frameArea = canvas.width * canvas.height;
      let foundAadhaar = false;
      let bestArea = 0;

      for (let i = 0; i < contours.size(); i++) {
        const contour = contours.get(i);
        try {
          const area = cv.contourArea(contour);
          if (area < frameArea * 0.06 || area > frameArea * 0.95) {
            continue;
          }

          const perimeter = cv.arcLength(contour, true);
          if (!perimeter) continue;

          const approx = new cv.Mat();
          cv.approxPolyDP(
            contour,
            approx,
            Math.max(2, perimeter * 0.025),
            true,
          );

          if (approx.rows === 4 && cv.isContourConvex(approx)) {
            const points: Array<{ x: number; y: number }> = [];
            for (let p = 0; p < 4; p++) {
              points.push({
                x: approx.intPtr(p, 0)[0],
                y: approx.intPtr(p, 0)[1],
              });
            }

            const distance = (
              a: { x: number; y: number },
              b: { x: number; y: number },
            ) => Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2));

            const side1 = distance(points[0], points[1]);
            const side2 = distance(points[1], points[2]);
            const side3 = distance(points[2], points[3]);
            const side4 = distance(points[3], points[0]);

            const width = (side1 + side3) / 2;
            const height = (side2 + side4) / 2;

            if (width > 0 && height > 0) {
              const ratio = Math.max(width, height) / Math.min(width, height);
              const looksLikeAadhaar = ratio >= 1.25 && ratio <= 2.0;
              const largeEnough =
                width >= canvas.width * 0.25 || height >= canvas.height * 0.25;

              if (looksLikeAadhaar && largeEnough && area > bestArea) {
                bestArea = area;
                foundAadhaar = true;
              }
            }
          }
          approx.delete();
        } catch {
          /* No additional action is required. */
        } finally {
          contour.delete();
        }
      }

      if (!foundAadhaar) {
        const roiX = Math.round(canvas.width * 0.1);
        const roiY = Math.round(canvas.height * 0.18);
        const roiWidth = Math.round(canvas.width * 0.8);
        const roiHeight = Math.round(canvas.height * 0.64);

        if (roiWidth > 0 && roiHeight > 0) {
          const roi = gray.roi(new cv.Rect(roiX, roiY, roiWidth, roiHeight));
          const mean = cv.mean(roi)[0];

          const roiEdges = edges.roi(
            new cv.Rect(roiX, roiY, roiWidth, roiHeight),
          );
          const edgeNonZero = cv.countNonZero(roiEdges);
          const roiArea = roiWidth * roiHeight;
          const edgeDensity = edgeNonZero / roiArea;

          if (mean > 105 && edgeDensity > 0.008) {
            foundAadhaar = true;
          }

          roi.delete();
          roiEdges.delete();
        }
      }

      contours.delete();
      hierarchy.delete();
      src.delete();
      gray.delete();
      blurred.delete();
      edges.delete();
      morphed.delete();

      setIsDocumentDetected(foundAadhaar);
    } catch (error) {
      logClientError("Dashboard operation failed", error);
      setIsDocumentDetected(false);
    }

    if (webStreamRef.current) {
      detectionFrameRef.current = requestAnimationFrame(detectAadhaarDocument);
    }
  }, [getOpenCv]);

  const handleStartWebCamera = async () => {
    setActiveProofMode("SCANNER");
    setScannerErrorMsg("");
    setWebCameraError("");
    setWebScanResult("idle");
    setScannerWorkflowState("scanning");
    setIsCameraStarting(true);
    setIsExistingFromScan(false);
    setMatchedExistingCustomer(null);
    setIsDocumentDetected(false);

    try {
      stopWebCamera();

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera is not supported by this browser.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      webStreamRef.current = stream;
      setIsWebCameraOpen(true);

      requestAnimationFrame(() => {
        const video = webVideoRef.current;
        if (!video) {
          setIsCameraStarting(false);
          return;
        }

        video.srcObject = stream;
        video
          .play()
          .then(() => {
            setIsCameraStarting(false);
            stopDocumentDetection();
            detectionFrameRef.current = requestAnimationFrame(
              detectAadhaarDocument,
            );
          })
          .catch((error) => {
            logClientError("Dashboard operation failed", error);
            setIsCameraStarting(false);
          });
      });
    } catch (error: unknown) {
      logClientError("Dashboard operation failed", error);
      stopWebCamera();
      setIsCameraStarting(false);

      const message =
        (error instanceof Error ? error.name : "") === "NotAllowedError"
          ? "Camera permission denied. Please allow camera access in your browser."
          : (error instanceof Error ? error.name : "") === "NotFoundError"
            ? "No camera found on this device."
            : (error instanceof Error ? error.name : "") === "NotReadableError"
              ? "Camera is already being used by another application."
              : getApiErrorMessage(error, "Unable to open camera.");

      setWebCameraError(message);
      setScannerErrorMsg(message);
      setScannerWorkflowState("scanner_error");
    }
  };

  const handleCaptureWebDocument = async () => {
    return runAction("handleCaptureWebDocument", async () => {
      if (!isDocumentDetected) {
        showToast(
          "Please position the ID card correctly inside the frame.",
          "warning",
        );
        return;
      }

      const video = webVideoRef.current;
      if (
        !video ||
        video.readyState < 2 ||
        !video.videoWidth ||
        !video.videoHeight
      ) {
        showToast("Camera is not ready. Please wait.", "warning");
        return;
      }

      setIsCapturingDocument(true);
      setScannerWorkflowState("ocr_running");
      setScannerErrorMsg("");
      setWebScanResult("idle");

      try {
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Unable to capture camera frame.");
        }

        context.drawImage(video, 0, 0, canvas.width, canvas.height);

        const blob = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob((result) => resolve(result), "image/jpeg", 0.94);
        });

        if (!blob || !blob.size) {
          throw new Error("Unable to capture document image.");
        }

        const file = new File([blob], `id_scan_${Date.now()}.jpg`, {
          type: "image/jpeg",
        });

        setScannedDocumentBlob(file);
        setSelectedFile(null);

        if (scannedImageUrl) {
          URL.revokeObjectURL(scannedImageUrl);
        }

        const imageUrl = URL.createObjectURL(file);
        setPreviewUrl(imageUrl);
        setScannedImageUrl(imageUrl);

        setFormData((prev) => ({
          ...prev,
          idProofType: "AADHAR",
          idProofImage: file,
        }));

        stopWebCamera();

        // OCR Server Processing
        const payload = new FormData();
        payload.append("file", file, file.name);

        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");
        if (branchId) payload.append("branch_id", branchId);
        if (hotelId) payload.append("hotel_id", hotelId);
        payload.append("source", "WEB_CAMERA");
        payload.append("idProofType", "AADHAR");

        const response = await server_post_data(scan_id, payload);

        if (!response?.data?.success) {
          throw new Error(
            response?.data?.message || "ID could not be recognized.",
          );
        }

        const data = response?.data?.data || {};
        if (!data.ocr) {
          throw new Error(
            "ID image captured, but details could not be extracted.",
          );
        }

        const detectedState = data.ocr.state || "";
        const stateCode =
          data.ocr.stateCode ||
          indianStateCodes[detectedState.trim().toUpperCase()] ||
          "";

        setFormData((prev) => ({
          ...prev,
          name: data.ocr.name || prev.name,
          gender: data.ocr.gender || prev.gender,
          idProofType: "AADHAR",
          idProofNumber: data.ocr.idProofNumber || prev.idProofNumber,
          address: data.ocr.address || prev.address,
          state: detectedState || prev.state,
          stateCode: stateCode || prev.stateCode,
        }));

        // Match check
        if (data.isExistingCustomer && data.customer) {
          const existing = data.customer as Customer;
          setIsExistingFromScan(true);
          setMatchedExistingCustomer(existing);

          setFormData((prev) => ({
            ...prev,
            customerId: existing._id || existing.customer_id || prev.customerId,
            name: existing.name || prev.name,
            mobile: existing.mobile || prev.mobile,
            email: existing.email || prev.email,
            gender: existing.gender || prev.gender,
            address: existing.address || prev.address,
            state: existing.state || prev.state,
            stateCode: existing.stateCode || prev.stateCode,
            idProofType: "AADHAR",
            idProofNumber: existing.idProofNumber || prev.idProofNumber,
            customerType: normalizeCustomerType(existing.customerType),
            companyId:
              existing.companyId || existing.company?._id || prev.companyId,
          }));

          showToast(
            "Existing customer matched. Details auto-filled.",
            "success",
          );
        } else {
          showToast("ID scanned successfully. Details auto-filled.", "success");
        }

        setWebScanResult("success");
        setScannerWorkflowState("ocr_success");
      } catch (error: unknown) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(error, Object.keys(formData)),
        }));

        logClientError("Dashboard operation failed", error);
        setWebScanResult("failed");
        setScannerWorkflowState("scanner_error");
        setScannerErrorMsg(
          getApiErrorMessage(error, "ID recognition failed. Try again."),
        );
      } finally {
        setIsCapturingDocument(false);
      }
    });
  };

  // ─── Input Handlers ──────────────────────────────────────────────────────

  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) => {
    const { name } = e.target;
    let { value } = e.target;

    if (name === "mobile") {
      value = value.replace(/\D/g, "").slice(0, 10);
    }

    setFormData((prev) => {
      const updated = { ...prev, [name]: value };

      if (name === "state") {
        const upperState = value.trim().toUpperCase();
        const code = indianStateCodes[upperState] || "";
        updated.stateCode = code;
        if (code && formErrors.stateCode) {
          setFormErrors((errs) => ({ ...errs, stateCode: "" }));
        }
      }

      return updated;
    });

    if (value.trim() !== "") {
      if (formErrors[name]) {
        setFormErrors((prev) => ({ ...prev, [name]: "" }));
      }
    }
    setServerError("");
  };

  const handleCustomerTypeChange = (type: CustomerType) => {
    setFormData((prev) => ({
      ...prev,
      customerType: type,
      companyId: type === "INDIVIDUAL" ? "" : prev.companyId,
    }));

    if (type === "INDIVIDUAL" && formErrors.companyId) {
      setFormErrors((prev) => ({
        ...prev,
        companyId: "",
      }));
    }

    setServerError("");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    return runAction("handleFileChange", async () => {
      const file = e.target.files?.[0];
      if (!file) return;

      setActiveProofMode("MANUAL");
      setSelectedFile(file);
      setScannedDocumentBlob(null);
      setScannedImageUrl(null);

      setFormData((prev) => ({
        ...prev,
        idProofImage: file,
      }));

      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewUrl(reader.result as string);
      };
      reader.readAsDataURL(file);

      if (formErrors.idProofImage) {
        setFormErrors((prev) => ({ ...prev, idProofImage: "" }));
      }

      // Attempt Manual OCR
      try {
        setScannerWorkflowState("ocr_running");
        const payload = new FormData();
        payload.append("file", file, file.name);

        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");
        if (branchId) payload.append("branch_id", branchId);
        if (hotelId) payload.append("hotel_id", hotelId);
        payload.append("source", "MANUAL_UPLOAD");

        const response = await server_post_data(scan_id, payload);

        if (response?.data?.success && response?.data?.data?.ocr) {
          const data = response.data.data;

          setFormData((prev) => {
            const state = data.ocr.state || prev.state;
            const stateCode =
              data.ocr.stateCode ||
              indianStateCodes[state?.trim().toUpperCase()] ||
              prev.stateCode;

            return {
              ...prev,
              name: data.ocr.name || prev.name,
              gender: data.ocr.gender || prev.gender,
              idProofType: data.ocr.idProofType || prev.idProofType,
              idProofNumber: data.ocr.idProofNumber || prev.idProofNumber,
              address: data.ocr.address || prev.address,
              state,
              stateCode,
            };
          });

          setScannerWorkflowState("ocr_success");
          showToast("Image uploaded & details extracted.", "success");
        } else {
          setScannerWorkflowState("idle");
          showToast(
            "Image uploaded. You can fill remaining fields manually.",
            "warning",
          );
        }
      } catch (error) {
        if (normalizeApiError(error).kind === "cancelled") return;
        reportActionError(error);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(error, Object.keys(formData)),
        }));

        logClientError("Dashboard operation failed", error);
        setScannerWorkflowState("idle");
        showToast(
          getApiErrorMessage(
            error,
            "Unable to complete this request. Please try again.",
          ),
          "warning",
        );
      }
    });
  };

  const removeFile = () => {
    stopWebCamera();

    if (scannedImageUrl) {
      URL.revokeObjectURL(scannedImageUrl);
    }

    setSelectedFile(null);
    setPreviewUrl(null);
    setExistingImageUrl(null);
    setScannedDocumentBlob(null);
    setScannedImageUrl(null);
    setIsExistingFromScan(false);
    setMatchedExistingCustomer(null);

    setScannerWorkflowState("idle");
    setScannerErrorMsg("");
    setWebCameraError("");
    setWebScanResult("idle");
    setIsDocumentDetected(false);

    setFormData((prev) => ({
      ...prev,
      idProofImage: null,
    }));

    setFormErrors((prev) => ({
      ...prev,
      idProofImage: "Please provide an ID Proof Image",
    }));
  };

  // ─── Submit Form ─────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    return runAction("handleSubmit", async () => {
      e.preventDefault();
      setServerError("");
      setFormErrors({});

      const errors: Record<string, string> = {};

      if (!formData.name.trim()) {
        errors.name = "Please fill this field";
      } else if (!/^[a-zA-Z\s]+$/.test(formData.name)) {
        errors.name = "Only letters and spaces are allowed in name";
      }

      if (!formData.mobile.trim()) {
        errors.mobile = "Please fill this field";
      } else if (!/^[0-9]{10}$/.test(formData.mobile.trim())) {
        errors.mobile = "Mobile number must be exactly 10 digits";
      }

      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!formData.email.trim()) {
        errors.email = "Please fill this field";
      } else if (!emailRegex.test(formData.email.trim())) {
        errors.email = "Invalid email address format";
      }

      if (!formData.gender.trim()) {
        errors.gender = "Please fill this field";
      }
      if (
        formData.customerType === "TIE_UP_CORPORATE" &&
        !formData.companyId.trim()
      ) {
        errors.companyId = "Please select a company";
      }

      if (!formData.idProofType.trim()) {
        errors.idProofType = "Please fill this field";
      }

      if (!formData.idProofNumber.trim()) {
        errors.idProofNumber = "Please fill this field";
      }

      const hasProof = Boolean(
        previewUrl ||
        selectedFile ||
        formData.idProofImage ||
        scannedImageUrl ||
        scannedDocumentBlob ||
        existingImageUrl,
      );

      if (!hasProof) {
        errors.idProofImage = "Please scan or upload an ID Proof document";
      }

      if (!formData.address.trim()) {
        errors.address = "Please fill this field";
      }

      if (!formData.state.trim()) {
        errors.state = "Please fill this field";
      }

      if (!formData.stateCode.trim()) {
        errors.stateCode = "Please fill this field";
      }

      if (Object.keys(errors).length > 0) {
        setFormErrors(errors);
        setServerError("Please fill all required fields before submitting.");
        return;
      }

      setIsSubmitting(true);

      try {
        const formDataToSend = new FormData();
        formDataToSend.append("name", formData.name.trim());
        formDataToSend.append("mobile", formData.mobile.trim());
        formDataToSend.append("email", formData.email.trim());
        formDataToSend.append("gender", formData.gender);
        formDataToSend.append("address", formData.address.trim());
        formDataToSend.append("state", formData.state);
        formDataToSend.append("stateCode", formData.stateCode);
        formDataToSend.append("idProofType", formData.idProofType);
        formDataToSend.append("idProofNumber", formData.idProofNumber.trim());

        if (scannedDocumentBlob || scannedImageUrl) {
          formDataToSend.append("idProofSource", "SCAN");
        } else {
          formDataToSend.append("idProofSource", "MANUAL");
        }

        if (scannedDocumentBlob) {
          formDataToSend.append(
            "idProofImage",
            scannedDocumentBlob,
            "scanned_id.jpg",
          );
        } else if (selectedFile) {
          formDataToSend.append("idProofImage", selectedFile);
        } else if (existingImageUrl) {
          formDataToSend.append("idProofImage", existingImageUrl);
        }

        if (formData.notes) {
          formDataToSend.append("notes", formData.notes.trim());
        }

        formDataToSend.append("customerType", formData.customerType);
        if (
          formData.customerType === "TIE_UP_CORPORATE" &&
          formData.companyId
        ) {
          formDataToSend.append("companyId", formData.companyId);
          formDataToSend.append("company_id", formData.companyId);
        }

        const branchId = localStorage.getItem("branch-id");
        const hotelId = localStorage.getItem("hotel-id");
        if (branchId) formDataToSend.append("branch_id", branchId);
        if (hotelId) formDataToSend.append("hotel_id", hotelId);

        const custId = isEditMode ? customerIdFromUrl : formData.customerId;
        if (custId) {
          formDataToSend.append("customer_id", custId);
          formDataToSend.append("customerId", custId);
        }

        const res = await server_post_data(
          create_update_customer,
          formDataToSend,
        );

        if (res?.data?.success) {
          showToast(
            isEditMode
              ? "Customer updated successfully!"
              : "Customer created successfully!",
            "success",
          );
          stopWebCamera();
          scheduleTimeout(() => {
            navigate({ to: "/app/customers" });
          }, 500);
        } else {
          const msg = res?.data?.message || "Operation failed";
          setServerError(msg);
          showToast(msg, "error");
        }
      } catch (err: unknown) {
        if (normalizeApiError(err).kind === "cancelled") return;
        reportActionError(err);
        setFormErrors((prev) => ({
          ...prev,
          ...getApiFieldErrors(err, Object.keys(formData)),
        }));

        logClientError("Dashboard operation failed", err);
        const msg = getApiErrorMessage(err, "Error saving customer");
        setServerError(msg);
        showToast(
          getApiErrorMessage(
            err,
            "Unable to complete this request. Please try again.",
          ),
          "error",
        );
      } finally {
        setIsSubmitting(false);
      }
    });
  };

  useEffect(() => {
    return () => {
      stopWebCamera();
    };
  }, [stopWebCamera]);

  if (loadingCustomer) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <RefreshCw className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }
  const goToCoprate = () => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem("lastActiveSidebarPath", "/app/corporate");
    }
    navigate({ to: "/app/corporate" });
  };
  return (
    <div className="mx-auto pb-12">
      <ApiErrorAlert error={actionError} />

      {/* Toast */}
      {toast.show && (
        <div
          className={`fixed top-4 right-4 z-50 p-4 rounded-xl shadow-xl flex items-center gap-3 min-w-[300px] border ${
            toast.type === "success"
              ? "bg-green-50 border-green-200"
              : toast.type === "warning"
                ? "bg-yellow-50 border-yellow-200"
                : "bg-red-50 border-red-200"
          }`}
        >
          <div
            className={`p-1 rounded-full ${
              toast.type === "success"
                ? "bg-green-100"
                : toast.type === "warning"
                  ? "bg-yellow-100"
                  : "bg-red-100"
            }`}
          >
            {toast.type === "success" ? (
              <Check className="w-5 h-5 text-green-600" />
            ) : toast.type === "warning" ? (
              <AlertTriangle className="w-5 h-5 text-yellow-600" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600" />
            )}
          </div>
          <span className="text-sm font-medium text-foreground flex-1">
            {toast.message}
          </span>
          <button
            onClick={() =>
              setToast({ show: false, message: "", type: "success" })
            }
          >
            <X className="w-4 h-4 text-gray-400 hover:text-gray-600" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            stopWebCamera();
            navigate({ to: "/app/customers" });
          }}
          className="p-2 rounded-xl hover:bg-muted border border-border bg-card shadow-sm transition-all"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {isEditMode ? "Edit Customer" : "Add Customer"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isEditMode
              ? "Update existing customer details and identity proofs"
              : "Scan Aadhaar or enter customer registration information"}
          </p>
        </div>
      </div>

      {serverError && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3.5 text-sm flex items-start gap-2.5 animate-in fade-in">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span className="font-medium">{serverError}</span>
        </div>
      )}

      <form
        id="customer-page-form"
        onSubmit={handleSubmit}
        className="bg-card border border-border rounded-2xl shadow-sm p-6 space-y-6 mt-4"
      >
        <ApiErrorAlert error={actionError} />

        {/* ─── Customer Type & Corporate Company ─────────────────────────── */}
        <div>
          <label className={labelBase}>
            Customer Type <span className="text-red-500">*</span>
          </label>

          <div className="grid grid-cols-2 gap-3 max-w-md">
            <button
              type="button"
              onClick={() => handleCustomerTypeChange("INDIVIDUAL")}
              className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                formData.customerType === "INDIVIDUAL"
                  ? "bg-primary/10 border-primary text-primary"
                  : "border-border text-muted-foreground hover:border-border/80"
              }`}
            >
              <User className="w-4 h-4" />
              Individual
            </button>

            <button
              type="button"
              onClick={() => handleCustomerTypeChange("TIE_UP_CORPORATE")}
              className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                formData.customerType === "TIE_UP_CORPORATE"
                  ? "bg-primary/10 border-primary text-primary"
                  : "border-border text-muted-foreground hover:border-border/80"
              }`}
            >
              <Briefcase className="w-4 h-4" />
              Tie-up Corporate
            </button>
          </div>
        </div>

        {formData.customerType === "TIE_UP_CORPORATE" && (
          <div className="relative company-dropdown-container max-w-md">
            <label className={labelBase}>
              Company <span className="text-red-500">*</span>
            </label>
            <div className="flex gap-2" style={{ alignItems: "center" }}>
              <button
                type="button"
                onClick={() => setIsCompanyOpen(!isCompanyOpen)}
                className={`${inputBase} ${
                  formErrors.companyId
                    ? "border-red-500 bg-red-50/20"
                    : "border-border"
                } text-left flex justify-between items-center`}
              >
                <span
                  className={
                    formData.companyId
                      ? "text-foreground font-medium"
                      : "text-muted-foreground"
                  }
                >
                  {formData.companyId
                    ? companies.find((c) => c._id === formData.companyId)
                        ?.name || "Select Company"
                    : loadingCompanies
                      ? "Loading companies..."
                      : "Select Company"}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${
                    isCompanyOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={goToCoprate}
                className="mt-0 flex whitespace-nowrap items-center gap-1.5 text-sm text-primary hover:underline"
              >
                <Briefcase className="w-3.5 h-3.5" />
                Add Company
              </button>
            </div>

            {isCompanyOpen && (
              <div className="absolute z-20 mt-1.5 w-full bg-card border border-border rounded-xl shadow-xl overflow-hidden">
                <div className="p-2 border-b border-border bg-muted/20">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                      type="text"
                      value={companySearch}
                      onChange={(e) => setCompanySearch(e.target.value)}
                      placeholder="Search company..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs border border-border rounded-lg bg-card focus:outline-none focus:ring-2 focus:ring-primary"
                      autoFocus
                    />
                  </div>
                </div>

                <div className="max-h-48 overflow-y-auto divide-y divide-border/40">
                  {companies
                    .filter((c) =>
                      c.name
                        .toLowerCase()
                        .includes(companySearch.toLowerCase()),
                    )
                    .map((company) => (
                      <button
                        key={company._id}
                        type="button"
                        onClick={() => {
                          setFormData((prev) => ({
                            ...prev,
                            companyId: company._id,
                          }));
                          setIsCompanyOpen(false);
                          setCompanySearch("");
                          setFormErrors((prev) => ({ ...prev, companyId: "" }));
                        }}
                        className={`w-full px-3.5 py-2 text-left text-xs hover:bg-primary/10 transition-colors flex items-center justify-between ${
                          formData.companyId === company._id
                            ? "bg-primary/10 text-primary font-semibold"
                            : "text-foreground"
                        }`}
                      >
                        <span>{company.name}</span>
                        {company.gstin && (
                          <span className="text-[11px] text-muted-foreground font-mono bg-muted px-1.5 py-0.5 rounded">
                            {company.gstin}
                          </span>
                        )}
                      </button>
                    ))}
                </div>
              </div>
            )}
            {formErrors.companyId && (
              <p className="text-xs text-red-500 font-medium mt-1.5 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {formErrors.companyId}
              </p>
            )}
          </div>
        )}

        {/* ─── Verification & Scanner UI ─────────────────────────────────── */}
        <div className="border border-border rounded-2xl bg-muted/10 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <label className={labelBase}>
                ID Proof Verification & Scanner{" "}
                <span className="text-red-500">*</span>
              </label>
              <p className="text-xs text-muted-foreground">
                Scan ID live via camera to auto-read details or select manual
                document upload
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-muted/40 border border-border rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setActiveProofMode("SCANNER");
                  setScannerWorkflowState("idle");
                  setScannerErrorMsg("");
                  setWebCameraError("");
                  setWebScanResult("idle");
                }}
                className={`flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                  activeProofMode === "SCANNER"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-background"
                }`}
              >
                <Scan className="w-4 h-4" />
                <span>Camera Scan</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopWebCamera();
                  setActiveProofMode("MANUAL");
                  setScannerWorkflowState("idle");
                  setScannerErrorMsg("");
                  setWebScanResult("idle");
                  setWebCameraError("");
                }}
                className={`flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                  activeProofMode === "MANUAL"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-background"
                }`}
              >
                <Upload className="w-4 h-4" />
                <span>Manual Upload</span>
              </button>
            </div>
          </div>

          {activeProofMode === "SCANNER" && (
            <div className="border border-border bg-card rounded-xl overflow-hidden shadow-inner">
              {previewUrl && webScanResult === "success" ? (
                <div className="p-4">
                  <div className="relative rounded-xl overflow-hidden border-2 border-green-500 bg-black max-h-[380px] flex items-center justify-center">
                    <img
                      src={previewUrl}
                      alt="Captured ID"
                      className="w-full max-h-[360px] object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-center gap-3 mt-4">
                    <button
                      type="button"
                      onClick={handleStartWebCamera}
                      disabled={isCapturingDocument}
                      className="px-4 py-2 border border-border rounded-xl text-sm font-medium bg-card hover:bg-muted"
                    >
                      <Scan className="w-4 h-4 inline mr-2" />
                      Scan Again
                    </button>
                    <button
                      type="button"
                      onClick={removeFile}
                      disabled={isCapturingDocument}
                      className="px-4 py-2 border border-red-200 text-red-600 rounded-xl text-sm font-medium hover:bg-red-50"
                    >
                      <X className="w-4 h-4 inline mr-2" />
                      Remove
                    </button>
                  </div>
                  {scannerWorkflowState === "ocr_success" && (
                    <div className="mt-3 p-3 bg-green-50 border border-green-200 rounded-xl">
                      <div className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-green-600 mt-0.5" />
                        <div>
                          <p className="text-xs font-bold text-green-700">
                            Document Successfully Recognized
                          </p>
                          <p className="text-xs text-green-600 mt-0.5">
                            Customer details have been extracted and
                            auto-filled.
                          </p>
                          {isExistingFromScan && matchedExistingCustomer && (
                            <p className="text-xs font-semibold text-green-800 mt-1">
                              Matched Customer: {matchedExistingCustomer.name}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : isCapturingDocument ||
                scannerWorkflowState === "ocr_running" ? (
                <div className="p-8 text-center bg-black/90 rounded-xl flex flex-col items-center justify-center min-h-[260px]">
                  <RefreshCw className="w-10 h-10 text-primary animate-spin mb-3" />
                  <p className="text-white text-sm font-semibold">
                    Reading ID Details...
                  </p>
                  <p className="text-white/60 text-xs mt-1">
                    Processing frame & extracting customer information
                  </p>
                </div>
              ) : isWebCameraOpen ? (
                <div className="p-4">
                  <div
                    className={`relative w-full aspect-video max-h-[420px] bg-black rounded-xl overflow-hidden border-4 transition-all duration-300 ${
                      isDocumentDetected ? "border-green-500" : "border-red-500"
                    }`}
                  >
                    <video
                      ref={webVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                    {isCameraStarting && (
                      <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center z-20">
                        <RefreshCw className="w-8 h-8 text-white animate-spin mb-2" />
                        <p className="text-white text-xs font-medium">
                          Opening camera...
                        </p>
                      </div>
                    )}
                    {!isCameraStarting && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div
                          className={`relative w-[82%] max-w-[500px] aspect-[1.58/1] rounded-xl border-4 transition-all duration-300 ${
                            isDocumentDetected
                              ? "border-green-500"
                              : "border-red-500"
                          }`}
                        >
                          <span className="absolute -top-1 -left-1 w-7 h-7 border-t-4 border-l-4 border-current rounded-tl-lg" />
                          <span className="absolute -top-1 -right-1 w-7 h-7 border-t-4 border-r-4 border-current rounded-tr-lg" />
                          <span className="absolute -bottom-1 -left-1 w-7 h-7 border-b-4 border-l-4 border-current rounded-bl-lg" />
                          <span className="absolute -bottom-1 -right-1 w-7 h-7 border-b-4 border-r-4 border-current rounded-br-lg" />
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-center gap-3 mt-4">
                    <button
                      type="button"
                      onClick={handleCaptureWebDocument}
                      disabled={
                        isCapturingDocument ||
                        isCameraStarting ||
                        isActionPending("handleCaptureWebDocument")
                      }
                      className="px-6 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold flex items-center gap-2 hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed shadow-sm"
                    >
                      <Scan className="w-4 h-4" />
                      Scan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopWebCamera();
                        setIsCameraStarting(false);
                      }}
                      disabled={isCapturingDocument}
                      className="px-4 py-2.5 border border-border rounded-xl text-sm font-medium bg-card hover:bg-muted"
                    >
                      Cancel
                    </button>
                  </div>
                  <p className="text-[11px] text-muted-foreground text-center mt-2">
                    Hold document steady until frame turns green, then click
                    Scan.
                  </p>
                </div>
              ) : (
                <div className="p-8 text-center">
                  <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-3">
                    <Scan className="w-7 h-7" />
                  </div>
                  <h4 className="text-sm font-semibold">Live ID Recognition</h4>
                  <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1 mb-4">
                    Position the Aadhaar / Card in front of your device camera
                    for direct auto detection.
                  </p>
                  <button
                    type="button"
                    onClick={handleStartWebCamera}
                    className="px-5 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold inline-flex items-center gap-2 hover:bg-primary/90 shadow-sm"
                  >
                    <Scan className="w-4 h-4" />
                    Open Camera Scanner
                  </button>
                  {webCameraError && (
                    <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl text-left max-w-md mx-auto">
                      <p className="text-xs font-semibold text-red-700">
                        Camera Notice
                      </p>
                      <p className="text-xs text-red-600 mt-0.5">
                        {webCameraError}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeProofMode === "MANUAL" && (
            <div>
              <div className="flex items-center gap-4">
                <label className="flex-1 border-2 border-dashed border-border rounded-xl p-5 text-center cursor-pointer hover:bg-muted/40 transition-all bg-card">
                  <Upload className="w-6 h-6 text-muted-foreground mx-auto mb-1.5" />
                  <p className="text-xs font-semibold text-foreground">
                    Upload ID Proof Image
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    JPG, PNG, WEBP files supported
                  </p>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                {previewUrl && (
                  <div className="relative w-24 h-24 rounded-xl overflow-hidden border border-border bg-muted/20 flex-shrink-0 shadow-sm">
                    <img
                      src={previewUrl}
                      alt="ID Proof"
                      className="w-full h-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={removeFile}
                      className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded-full hover:bg-red-700 transition-colors shadow"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {formErrors.idProofImage && (
            <p className="text-xs text-red-500 font-medium flex items-center gap-1 mt-1">
              <AlertCircle className="w-3.5 h-3.5" />
              {formErrors.idProofImage}
            </p>
          )}
        </div>

        {/* ─── Customer Details (3-Col Grids) ────────────────────────────── */}
        <div className={grid3}>
          <div>
            <label className={labelBase}>
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              name="name"
              value={formData.name}
              onChange={handleInputChange}
              className={`${inputBase} ${
                formErrors.name
                  ? "border-red-500 bg-red-50/20"
                  : "border-border"
              }`}
              placeholder="Customer full name"
            />
            {formErrors.name && (
              <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {formErrors.name}
              </p>
            )}
          </div>

          <div>
            <label className={labelBase}>
              Mobile <span className="text-red-500">*</span>
            </label>
            <input
              name="mobile"
              value={formData.mobile}
              maxLength={10}
              onChange={handleInputChange}
              className={`${inputBase} ${
                formErrors.mobile
                  ? "border-red-500 bg-red-50/20"
                  : "border-border"
              }`}
              placeholder="10 digit mobile"
            />
            {formErrors.mobile && (
              <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {formErrors.mobile}
              </p>
            )}
          </div>

          <div>
            <label className={labelBase}>
              Email <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              className={`${inputBase} ${
                formErrors.email
                  ? "border-red-500 bg-red-50/20"
                  : "border-border"
              }`}
              placeholder="name@example.com"
            />
            {formErrors.email && (
              <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {formErrors.email}
              </p>
            )}
          </div>
        </div>

        <div className={grid3}>
          <div>
            <label className={labelBase}>
              Gender <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <select
                name="gender"
                value={formData.gender}
                onChange={handleInputChange}
                className={`${inputBase} appearance-none ${
                  formErrors.gender
                    ? "border-red-500 bg-red-50/20"
                    : "border-border"
                }`}
              >
                <option value="">Select Gender</option>
                {genderOptions.map((g) => (
                  <option key={g} value={g}>
                    {g.charAt(0) + g.slice(1).toLowerCase()}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            {formErrors.gender && (
              <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {formErrors.gender}
              </p>
            )}
          </div>

          <div>
            <label className={labelBase}>
              ID Proof Type <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <select
                name="idProofType"
                value={formData.idProofType}
                onChange={handleInputChange}
                className={`${inputBase} appearance-none ${
                  formErrors.idProofType
                    ? "border-red-500 bg-red-50/20"
                    : "border-border"
                }`}
              >
                {idProofTypes.map((t) => (
                  <option key={t} value={t}>
                    {t.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            {formErrors.idProofType && (
              <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {formErrors.idProofType}
              </p>
            )}
          </div>

          <div>
            <label className={labelBase}>
              ID Proof Number <span className="text-red-500">*</span>
            </label>
            <input
              name="idProofNumber"
              value={formData.idProofNumber}
              onChange={handleInputChange}
              className={`${inputBase} ${
                formErrors.idProofNumber
                  ? "border-red-500 bg-red-50/20"
                  : "border-border"
              }`}
              placeholder="Identity document number"
            />
            {formErrors.idProofNumber && (
              <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {formErrors.idProofNumber}
              </p>
            )}
          </div>
        </div>

        <div>
          <label className={labelBase}>
            Address <span className="text-red-500">*</span>
          </label>
          <textarea
            name="address"
            value={formData.address}
            onChange={handleInputChange}
            rows={2}
            className={`${inputBase} ${
              formErrors.address
                ? "border-red-500 bg-red-50/20"
                : "border-border"
            } resize-none`}
            placeholder="Street, locality, city, pincode"
          />
          {formErrors.address && (
            <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              {formErrors.address}
            </p>
          )}
        </div>

        <div className={grid3}>
          <div className="relative state-dropdown-container sm:col-span-2">
            <label className={labelBase}>
              State <span className="text-red-500">*</span>
            </label>
            <button
              type="button"
              onClick={() => setIsStateOpen(!isStateOpen)}
              className={`${inputBase} ${
                formErrors.state
                  ? "border-red-500 bg-red-50/20"
                  : "border-border"
              } text-left flex justify-between items-center`}
            >
              <span
                className={
                  formData.state
                    ? "text-foreground font-medium"
                    : "text-muted-foreground"
                }
              >
                {formData.state
                  ? getStateLabel(formData.state)
                  : "Select State"}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${
                  isStateOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {isStateOpen && (
              <div className="absolute z-20 mt-1.5 w-full bg-card border border-border rounded-xl shadow-xl overflow-hidden">
                <div className="p-2 border-b border-border bg-muted/20">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                      value={stateSearch}
                      onChange={(e) => setStateSearch(e.target.value)}
                      placeholder="Search state..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs border border-border rounded-lg bg-card focus:outline-none focus:ring-2 focus:ring-primary"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="max-h-48 overflow-y-auto divide-y divide-border/40">
                  {stateOptions
                    .filter((s) =>
                      s.label.toLowerCase().includes(stateSearch.toLowerCase()),
                    )
                    .map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        className="w-full px-3.5 py-2 text-left text-xs hover:bg-primary/10 flex justify-between items-center"
                        onClick={() => {
                          setFormData((p) => ({
                            ...p,
                            state: s.value,
                            stateCode: s.code,
                          }));
                          setIsStateOpen(false);
                          setStateSearch("");
                          setFormErrors((p) => ({
                            ...p,
                            state: "",
                            stateCode: "",
                          }));
                        }}
                      >
                        <span>{s.label}</span>
                        <span className="font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded text-[11px]">
                          {s.code}
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            )}
            {formErrors.state && (
              <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {formErrors.state}
              </p>
            )}
          </div>

          <div>
            <label className={labelBase}>State Code</label>
            <input
              value={formData.stateCode}
              readOnly
              className={`${inputBase} border-border bg-muted/40 font-mono`}
              placeholder="Auto-filled code"
            />
          </div>
        </div>

        <div>
          <label className={labelBase}>Notes</label>
          <textarea
            name="notes"
            value={formData.notes}
            onChange={handleInputChange}
            rows={2}
            className={`${inputBase} border-border resize-none`}
            placeholder="Preferences, requirements, or additional remarks..."
          />
        </div>

        {/* ─── Actions ───────────────────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row gap-3 pt-3">
          <button
            type="submit"
            disabled={
              isSubmitting ||
              scannerWorkflowState === "scanning" ||
              scannerWorkflowState === "ocr_running" ||
              isActionPending("handleSubmit")
            }
            className="flex-1 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-semibold text-sm flex items-center justify-center gap-2 hover:bg-primary/90 disabled:opacity-60 shadow-sm"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                {isEditMode ? "Updating..." : "Creating..."}
              </>
            ) : isEditMode ? (
              "Update Customer"
            ) : (
              "Create Customer"
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              stopWebCamera();
              navigate({ to: "/app/customers" });
            }}
            className="px-6 py-2.5 bg-muted rounded-xl text-sm font-medium hover:bg-muted/80 transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

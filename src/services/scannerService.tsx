export interface ScannedDocumentResult {
  image: Blob | File;
  mimeType: string;
  fileName?: string;
}

export interface IScannerService {
  isScannerAvailable(): Promise<boolean>;
  startScan(): Promise<ScannedDocumentResult>;
  cancelScan(): Promise<void>;
}

class PhysicalScannerService implements IScannerService {
  private localBridgeUrl = "http://127.0.0.1:9221/api/v1/scanner";

  private abortController: AbortController | null = null;

  async isScannerAvailable(): Promise<boolean> {
    try {
      const response = await fetch(`${this.localBridgeUrl}/status`, {
        method: "GET",
        signal: AbortSignal.timeout(2500),
      });

      if (!response.ok) return false;

      const data = await response.json();

      return Boolean(
        data?.connected || data?.available || data?.status === "connected",
      );
    } catch {
      return false;
    }
  }

  async startScan(): Promise<ScannedDocumentResult> {
    this.abortController = new AbortController();

    try {
      const response = await fetch(`${this.localBridgeUrl}/scan`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          resolutionDpi: 300,
          colorMode: "COLOR",
          format: "IMAGE_JPEG",
          source: "FLATBED",
          autoCrop: true,
          deskew: true,
        }),
        signal: this.abortController.signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));

        throw new Error(
          errorData?.message ||
            `Scanner hardware error: ${response.statusText}`,
        );
      }

      const imageBlob = await response.blob();

      if (!imageBlob.size) {
        throw new Error("Scanner returned an empty document.");
      }

      const mimeType = imageBlob.type || "image/jpeg";

      const fileName = `scanned_document_${Date.now()}.jpg`;

      const file = new File([imageBlob], fileName, {
        type: mimeType,
      });

      return {
        image: file,
        mimeType,
        fileName,
      };
    } finally {
      this.abortController = null;
    }
  }

  async cancelScan(): Promise<void> {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    try {
      await fetch(`${this.localBridgeUrl}/cancel`, {
        method: "POST",
        signal: AbortSignal.timeout(1500),
      });
    } catch {
      // Ignore cancellation failures.
    }
  }
}

export const scannerService: IScannerService = new PhysicalScannerService();

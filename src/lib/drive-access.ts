const DRIVE_FILE_ID_PATTERN = /^[-\w]+$/;

export function driveAccessCandidates(link: string): string[] {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return [];
  }

  if (url.hostname !== "drive.google.com" || url.protocol !== "https:") {
    return [];
  }

  const pathMatch = url.pathname.match(/\/file\/d\/([^/]+)/);
  const fileId = pathMatch?.[1] ?? url.searchParams.get("id");
  if (!fileId || !DRIVE_FILE_ID_PATTERN.test(fileId)) {
    return [];
  }

  return [
    `https://drive.google.com/uc?export=view&id=${encodeURIComponent(fileId)}`,
    `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w1000`,
    `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}`,
  ];
}

function imageLoads(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = url;
  });
}

export async function isDriveLinkPublic(
  link: string,
  loadImage: (url: string) => Promise<boolean> = imageLoads,
): Promise<boolean> {
  for (const candidate of driveAccessCandidates(link)) {
    try {
      if (await loadImage(candidate)) {
        return true;
      }
    } catch {
      // A failed endpoint should not prevent trying the other public image URLs.
    }
  }
  return false;
}

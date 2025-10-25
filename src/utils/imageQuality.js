import * as exifr from 'exifr';

// Check image resolution
export const checkResolution = (width, height) => {
  const minWidth = 800;
  const minHeight = 600;

  if (width < minWidth || height < minHeight) {
    return {
      passed: false,
      message: `Upload higher resolution image (min ${minWidth}x${minHeight}). Current: ${width}x${height}`
    };
  }
  return { passed: true };
};

// Check file size
export const checkFileSize = (size) => {
  const maxSize = 8 * 1024 * 1024; // 8MB

  if (size > maxSize) {
    return {
      passed: false,
      message: `File too large (max 8MB). Current: ${(size / 1024 / 1024).toFixed(2)}MB`
    };
  }
  return { passed: true };
};

// Check EXIF for editing software
export const checkEXIF = async (file) => {
  try {
    const exif = await exifr.parse(file);

    if (!exif) {
      return {
        passed: true,
        warning: 'No EXIF data found - image may have been edited'
      };
    }

    const editingSoftware = ['photoshop', 'gimp', 'adobe', 'pixelmator', 'affinity', 'coreldraw'];
    const software = (exif.Software || '').toLowerCase();

    const isEdited = editingSoftware.some(s => software.includes(s));

    if (isEdited) {
      return {
        passed: false,
        message: 'Image appears edited. Please upload original unedited photo'
      };
    }

    return { passed: true, exif };
  } catch (error) {
    console.error('EXIF check error:', error);
    return {
      passed: true,
      warning: 'Could not read EXIF data'
    };
  }
};

// Check image blur using Laplacian variance
export const checkBlur = async (file) => {
  return new Promise((resolve) => {
    const img = new Image();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const gray = convertToGrayscale(imageData);
      const variance = calculateLaplacianVariance(gray, canvas.width, canvas.height);

      const threshold = 100;
      const score = Math.min(variance / 2, 100);

      if (variance < threshold) {
        resolve({
          passed: false,
          message: `Image is blurry (clarity score: ${score.toFixed(0)}/100). Please retake with steady hand`,
          score
        });
      } else {
        resolve({ passed: true, score });
      }
    };

    img.onerror = () => {
      resolve({ passed: true, warning: 'Could not analyze image quality' });
    };

    img.src = URL.createObjectURL(file);
  });
};

// Convert image to grayscale
const convertToGrayscale = (imageData) => {
  const gray = new Uint8ClampedArray(imageData.width * imageData.height);
  for (let i = 0; i < imageData.data.length; i += 4) {
    const r = imageData.data[i];
    const g = imageData.data[i + 1];
    const b = imageData.data[i + 2];
    gray[i / 4] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  return gray;
};

// Calculate Laplacian variance for blur detection
const calculateLaplacianVariance = (gray, width, height) => {
  const laplacian = [];

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const value =
        -1 * gray[idx - width - 1] + -1 * gray[idx - width] + -1 * gray[idx - width + 1] +
        -1 * gray[idx - 1] + 8 * gray[idx] + -1 * gray[idx + 1] +
        -1 * gray[idx + width - 1] + -1 * gray[idx + width] + -1 * gray[idx + width + 1];
      laplacian.push(value);
    }
  }

  const mean = laplacian.reduce((a, b) => a + b, 0) / laplacian.length;
  const variance = laplacian.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / laplacian.length;

  return variance;
};

// Run all quality checks
export const runQualityChecks = async (file) => {
  const results = {
    passed: true,
    messages: [],
    warnings: []
  };

  // File size check
  const sizeCheck = checkFileSize(file.size);
  if (!sizeCheck.passed) {
    results.passed = false;
    results.messages.push(sizeCheck.message);
    return results;
  }

  // Get image dimensions
  const dimensions = await getImageDimensions(file);

  // Resolution check
  const resCheck = checkResolution(dimensions.width, dimensions.height);
  if (!resCheck.passed) {
    results.passed = false;
    results.messages.push(resCheck.message);
    return results;
  }

  // EXIF check
  const exifCheck = await checkEXIF(file);
  if (!exifCheck.passed) {
    results.passed = false;
    results.messages.push(exifCheck.message);
  }
  if (exifCheck.warning) {
    results.warnings.push(exifCheck.warning);
  }

  // Blur check
  const blurCheck = await checkBlur(file);
  if (!blurCheck.passed) {
    results.passed = false;
    results.messages.push(blurCheck.message);
  }
  if (blurCheck.warning) {
    results.warnings.push(blurCheck.warning);
  }

  return results;
};

// Helper to get image dimensions
const getImageDimensions = (file) => {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.width, height: img.height });
    };
    img.src = URL.createObjectURL(file);
  });
};

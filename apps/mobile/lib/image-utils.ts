import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

export interface PickedImagePayload {
  uri: string;
  base64DataUri: string;
  width: number;
  height: number;
}

async function compressForUpload(
  asset: ImagePicker.ImagePickerAsset,
): Promise<PickedImagePayload> {
  const ctx = ImageManipulator.manipulate(asset.uri);
  const maxDim = 1280;
  if (asset.width > maxDim || asset.height > maxDim) {
    if (asset.width >= asset.height) {
      ctx.resize({ width: maxDim });
    } else {
      ctx.resize({ height: maxDim });
    }
  }
  const rendered = await ctx.renderAsync();
  const saved = await rendered.saveAsync({
    compress: 0.84,
    format: SaveFormat.JPEG,
    base64: true,
  });

  if (!saved.base64) {
    throw new Error("Could not encode the selected image.");
  }

  return {
    uri: saved.uri,
    base64DataUri: `data:image/jpeg;base64,${saved.base64}`,
    width: saved.width,
    height: saved.height,
  };
}

export async function pickImageFromCamera(): Promise<PickedImagePayload | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    throw new Error("Camera permission is required to take a photo.");
  }
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ["images"],
    // Keep natural vertical framing so full-body shopper shots & long coats aren't cropped
    allowsEditing: false,
    quality: 0.9,
  });
  if (result.canceled || !result.assets?.[0]) {
    return null;
  }
  return compressForUpload(result.assets[0]);
}

export async function pickImageFromGallery(): Promise<PickedImagePayload | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new Error("Photo library permission is required to choose an image.");
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    // Keep full garment / body framing intact for Gemini Vision & Clothsy AI
    allowsEditing: false,
    quality: 0.9,
  });
  if (result.canceled || !result.assets?.[0]) {
    return null;
  }
  return compressForUpload(result.assets[0]);
}

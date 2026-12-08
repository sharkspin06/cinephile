import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { savePhoto, removeStoredPhoto, isRealImage } from '../utils/photo-storage.util';
import { hasFace, NO_FACE_MESSAGE } from '../utils/face-detect.util';
import { ageFromBirthday, parseBirthday, MIN_DATING_AGE } from '../utils/age-range.util';
import { parseCoordinates } from '../utils/location.util';
import { parseLetterboxdUsername } from '../utils/letterboxd.util';
import { prisma } from '../lib/prisma';


export const getProfile = async (req: AuthRequest, res: Response) => {
  try {
    const found = await prisma.profile.findUnique({
      where: { userId: req.userId },
      include: { user: { select: { email: true } } },
    });

    if (!found) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    // The account email is shown on Edit profile (read-only; it can't be changed there)
    const { user, ...profile } = found;
    const email = user.email;

    // Keep the stored age in step with the birthday as years pass
    if (profile.birthday) {
      const currentAge = ageFromBirthday(profile.birthday);
      if (currentAge !== profile.age) {
        const updated = await prisma.profile.update({ where: { userId: req.userId }, data: { age: currentAge } });
        return res.json({ ...updated, email });
      }
    }

    res.json({ ...profile, email });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Failed to get profile' });
  }
};

export const updateProfile = async (req: AuthRequest, res: Response) => {
  try {
    const {
      name,
      birthday,
      gender,
      sexualOrientation,
      bio,
      location,
      latitude,
      longitude,
      zodiac,
      education,
      pets,
      drinkingHabits,
      smokingHabits,
      interests,
      topFilms,
      relationshipGoals,
      preferredGender,
      preferredAgeMin,
      preferredAgeMax,
      preferredDistance,
    } = req.body;


    const updateData: any = {};

    if (name !== undefined) updateData.name = name;
    // Age is never set directly; it always comes from the birthday
    if (birthday !== undefined) {
      const parsed = parseBirthday(birthday);
      if (!parsed) {
        return res.status(400).json({ error: 'Please enter a real birthday' });
      }
      const newAge = ageFromBirthday(parsed);
      if (newAge < MIN_DATING_AGE) {
        return res.status(400).json({ error: `You must be at least ${MIN_DATING_AGE} to use Cinephile` });
      }
      if (newAge > 100) {
        return res.status(400).json({ error: 'Please enter a valid birthday' });
      }
      updateData.birthday = parsed;
      updateData.age = newAge;
    }
    if (gender !== undefined) updateData.gender = gender;
    if (sexualOrientation !== undefined) {
      const allowed = ['straight', 'gay', 'lesbian', 'bisexual', 'pansexual', 'queer', 'asexual', 'demisexual', 'questioning', 'prefer-not-to-say'];
      if (!Array.isArray(sexualOrientation) || sexualOrientation.some((o: unknown) => !allowed.includes(o as string))) {
        return res.status(400).json({ error: 'Please choose a sexual orientation from the list' });
      }
      // One orientation per person (stored as a list so the column can grow later)
      updateData.sexualOrientation = (sexualOrientation as string[]).slice(0, 1);
    }
    if (bio !== undefined) updateData.bio = bio;
    if (req.body.letterboxdUsername !== undefined) {
      const letterboxd = parseLetterboxdUsername(req.body.letterboxdUsername);
      if (!letterboxd.ok) {
        return res.status(400).json({ error: letterboxd.error });
      }
      updateData.letterboxdUsername = letterboxd.username;
    }
    if (location !== undefined) updateData.location = location;
    if (latitude !== undefined || longitude !== undefined) {
      // Validated, then snapped to a ~1 km grid so exact positions are never stored
      const coords = parseCoordinates(latitude, longitude);
      if (!coords.ok) {
        return res.status(400).json({ error: coords.error });
      }
      updateData.latitude = coords.latitude;
      updateData.longitude = coords.longitude;
    }
    if (zodiac !== undefined) updateData.zodiac = zodiac;
    if (education !== undefined) updateData.education = education;
    if (pets !== undefined) updateData.pets = pets;
    if (drinkingHabits !== undefined) updateData.drinkingHabits = drinkingHabits;
    if (smokingHabits !== undefined) updateData.smokingHabits = smokingHabits;
    if (interests !== undefined) updateData.interests = interests;
    if (topFilms !== undefined) updateData.topFilms = topFilms;
    if (relationshipGoals !== undefined) updateData.relationshipGoals = relationshipGoals;
    if (preferredGender !== undefined) updateData.preferredGender = preferredGender;
    if (preferredAgeMin !== undefined) updateData.preferredAgeMin = parseInt(preferredAgeMin);
    if (preferredAgeMax !== undefined) updateData.preferredAgeMax = parseInt(preferredAgeMax);
    if (preferredDistance !== undefined) updateData.preferredDistance = parseInt(preferredDistance);

    const profile = await prisma.profile.update({
      where: { userId: req.userId },
      data: updateData,
    });


    res.json(profile);
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
};

export const uploadPhoto = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const profile = await prisma.profile.findUnique({
      where: { userId: req.userId },
    });

    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    // This becomes the profile picture, so it has to show a face
    if (!(await hasFace(req.file.buffer))) {
      return res.status(400).json({ error: NO_FACE_MESSAGE, code: 'NO_FACE' });
    }

    const photoUrl = await savePhoto(req.file);

    // Delete old profile picture from storage if it exists
    if (profile.photos.length > 0) {
      await removeStoredPhoto(profile.photos[0]);
    }

    // Replace the first photo (profile picture) or add if no photos exist
    const updatedPhotos = profile.photos.length > 0 
      ? [photoUrl, ...profile.photos.slice(1)]  // Replace first photo, keep the rest
      : [photoUrl];  // Add first photo if none exist

    const updatedProfile = await prisma.profile.update({
      where: { userId: req.userId },
      data: {
        photos: updatedPhotos,
        // The badge vouched for the old main photo; a new one needs a new selfie check
        ...(profile.verified ? { verified: false, verifiedAt: null } : {}),
      },
    });

    res.json({ photoUrl, photos: updatedProfile.photos, verified: updatedProfile.verified });
  } catch (error) {
    console.error('Upload photo error:', error);
    res.status(500).json({ error: 'Failed to upload photo' });
  }
};

// Profile picture plus extras
export const MAX_PHOTOS = 6;

export const addPhoto = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const profile = await prisma.profile.findUnique({ where: { userId: req.userId }, select: { photos: true } });
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }
    if (profile.photos.length >= MAX_PHOTOS) {
      return res.status(400).json({ error: `You can have up to ${MAX_PHOTOS} photos. Remove one to add another.` });
    }
    // Every photo has to show a face, not just the profile picture
    if (!(await hasFace(req.file.buffer))) {
      return res.status(400).json({ error: NO_FACE_MESSAGE, code: 'NO_FACE' });
    }

    const photoUrl = await savePhoto(req.file);

    const updatedProfile = await prisma.profile.update({
      where: { userId: req.userId },
      data: {
        photos: { push: photoUrl },
      },
    });

    res.json({ photoUrl, photos: updatedProfile.photos });
  } catch (error) {
    console.error('Add photo error:', error);
    res.status(500).json({ error: 'Failed to add photo' });
  }
};

/**
 * @route DELETE /api/profile/photos  { photoUrl }
 * Removes one of your extra photos. Only a photo that's really in your own profile can be removed
 * (so nobody can delete someone else's file), and never the profile picture: that one is changed
 * instead, since it has to show your face and is what verification checked.
 */
export const removePhoto = async (req: AuthRequest, res: Response) => {
  try {
    const photoUrl = req.body?.photoUrl;
    if (typeof photoUrl !== 'string' || !photoUrl) {
      return res.status(400).json({ error: 'Choose a photo to remove' });
    }

    const profile = await prisma.profile.findUnique({ where: { userId: req.userId }, select: { photos: true } });
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    const index = profile.photos.indexOf(photoUrl);
    if (index === -1) {
      // Already gone (e.g. removed on another device): just send back what's there
      return res.json({ photos: profile.photos });
    }
    if (index === 0) {
      return res.status(400).json({ error: 'Your profile picture can’t be removed. Change it instead.' });
    }

    const updatedProfile = await prisma.profile.update({
      where: { userId: req.userId },
      data: { photos: profile.photos.filter((_, i) => i !== index) },
      select: { photos: true },
    });
    // Only after the profile no longer points at it
    await removeStoredPhoto(photoUrl);

    res.json({ photos: updatedProfile.photos });
  } catch (error) {
    console.error('Remove photo error:', error);
    res.status(500).json({ error: 'Couldn’t remove that photo. Please try again.' });
  }
};

/**
 * @route POST /api/profile/face-check  multipart: photo
 * Tells the app straight away whether a photo would be accepted as a profile picture, so people
 * find out when they pick it instead of after signing up. Uploads still check again on their own.
 */
export const checkFace = async (req: Request, res: Response) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    if (!isRealImage(req.file.buffer)) return res.status(400).json({ error: 'That file isn’t a photo.' });

    const face = await hasFace(req.file.buffer);
    res.json(face ? { ok: true } : { ok: false, error: NO_FACE_MESSAGE, code: 'NO_FACE' });
  } catch (error) {
    console.error('Face check error:', error);
    // Never block someone because the check itself broke; the upload checks again
    res.json({ ok: true });
  }
};

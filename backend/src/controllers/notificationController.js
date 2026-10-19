import {
  getUserNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotificationRecord,
} from '../services/notificationService.js';
import { successResponse, errorResponse } from '../utils/apiResponse.js';

export const getNotifications = async (req, res, next) => {
  try {
    const data = await getUserNotifications(req.firebaseUid, req.user?.email);
    return successResponse(res, 'Notifications retrieved successfully', data);
  } catch (error) {
    next(error);
  }
};

export const markAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updated = await markNotificationAsRead(id, req.firebaseUid);
    if (!updated) {
      return errorResponse(res, 'Notification not found', 404);
    }
    return successResponse(res, 'Notification marked as read', { notification: updated });
  } catch (error) {
    next(error);
  }
};

export const markAllRead = async (req, res, next) => {
  try {
    await markAllNotificationsAsRead(req.firebaseUid, req.user?.email);
    return successResponse(res, 'All notifications marked as read');
  } catch (error) {
    next(error);
  }
};

export const deleteNotification = async (req, res, next) => {
  try {
    const { id } = req.params;
    await deleteNotificationRecord(id, req.firebaseUid);
    return successResponse(res, 'Notification deleted successfully');
  } catch (error) {
    next(error);
  }
};

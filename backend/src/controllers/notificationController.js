import {
  getUserNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  dismissNotificationRecord,
  savePushSubscription,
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

export const dismissNotification = async (req, res, next) => {
  try {
    const { id } = req.params;
    await dismissNotificationRecord(id, req.firebaseUid);
    return successResponse(res, 'Notification dismissed successfully');
  } catch (error) {
    next(error);
  }
};

export const savePushSubscriptionEndpoint = async (req, res, next) => {
  try {
    const { subscription } = req.body;
    if (!subscription || !subscription.endpoint) {
      return errorResponse(res, 'Valid push subscription object required', 400);
    }
    await savePushSubscription(req.firebaseUid, subscription);
    return successResponse(res, 'Push subscription registered successfully');
  } catch (error) {
    next(error);
  }
};

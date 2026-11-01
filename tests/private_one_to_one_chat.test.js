import test, { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { inMemoryChatMessages } from '../backend/src/models/ChatMessage.js';

describe('Vilo Meeting Platform — Private One-to-One Chat System', () => {
  const meetingId = 'meet_private_chat_test_100';

  const vicky = {
    userId: 'uid_vicky_101',
    name: 'Vicky Bhelave',
    profilePhoto: 'https://example.com/vicky.jpg',
    socketId: 'sock_vicky_01',
  };

  const rahul = {
    userId: 'uid_rahul_102',
    name: 'Rahul Sharma',
    profilePhoto: 'https://example.com/rahul.jpg',
    socketId: 'sock_rahul_02',
  };

  const aman = {
    userId: 'uid_aman_103',
    name: 'Aman Kumar',
    profilePhoto: 'https://example.com/aman.jpg',
    socketId: 'sock_aman_03',
  };

  // Mock Active Meeting Room state
  let roomState;

  beforeEach(() => {
    inMemoryChatMessages.length = 0;

    roomState = {
      meetingId,
      canonicalId: meetingId,
      chatAllowed: true,
      participants: new Map([
        [vicky.socketId, { ...vicky, role: 'HOST' }],
        [rahul.socketId, { ...rahul, role: 'PARTICIPANT' }],
        [aman.socketId, { ...aman, role: 'PARTICIPANT' }],
      ]),
    };
  });

  // Helper simulating backend handleChatMessage logic with strict privacy
  const processChatMessage = async (senderSocketId, payload) => {
    const rawMsg = payload?.message || payload || {};
    const rawText = (rawMsg.text || '').trim();

    if (!rawText) return { error: 'Message text cannot be empty' };

    const sender = roomState.participants.get(senderSocketId);
    if (!sender) return { error: 'Sender not in meeting' };

    const isPrivate = Boolean(
      rawMsg.isPrivate ||
      rawMsg.type === 'private' ||
      rawMsg.recipientSocketId ||
      rawMsg.recipientUserId
    );

    let targetRecipientSocketId = null;
    let recipientParticipant = null;

    if (isPrivate) {
      const candidateSocketId = rawMsg.recipientSocketId;
      const candidateUserId = rawMsg.recipientUserId;

      if (candidateSocketId && roomState.participants.has(candidateSocketId)) {
        targetRecipientSocketId = candidateSocketId;
        recipientParticipant = roomState.participants.get(candidateSocketId);
      } else if (candidateUserId) {
        for (const [sId, p] of roomState.participants.entries()) {
          if (p.userId === candidateUserId) {
            targetRecipientSocketId = sId;
            recipientParticipant = p;
            break;
          }
        }
      }

      if (!recipientParticipant || !targetRecipientSocketId) {
        return { error: 'Recipient is not currently in this meeting.' };
      }

      if (targetRecipientSocketId === senderSocketId || recipientParticipant.userId === sender.userId) {
        return { error: 'You cannot send private messages to yourself.' };
      }
    }

    const savedMsg = {
      _id: 'chat_' + Math.random().toString(36).substring(2, 9),
      meetingId,
      type: isPrivate ? 'private' : 'user',
      text: rawText,
      sender: {
        userId: sender.userId,
        name: sender.name,
        photo: sender.profilePhoto,
        socketId: senderSocketId,
      },
      recipient: isPrivate
        ? {
            userId: recipientParticipant.userId,
            name: recipientParticipant.name,
            photo: recipientParticipant.profilePhoto,
            socketId: targetRecipientSocketId,
          }
        : null,
      timestamp: new Date().toISOString(),
    };

    inMemoryChatMessages.push(savedMsg);

    // Track which sockets received the message
    const deliveredSockets = [];
    if (isPrivate) {
      deliveredSockets.push(senderSocketId);
      deliveredSockets.push(targetRecipientSocketId);
    } else {
      roomState.participants.forEach((_, sId) => deliveredSockets.push(sId));
    }

    return { success: true, message: savedMsg, deliveredSockets };
  };

  // Helper simulating backend handleChatHistory with strict privacy
  const getChatHistoryForSocket = (socketId) => {
    const requester = roomState.participants.get(socketId);
    const requesterUserId = requester?.userId || '';

    return inMemoryChatMessages.filter((m) => {
      if (m.meetingId !== meetingId || m.type === 'system') return false;
      if (m.type === 'user') return true;
      if (m.type === 'private') {
        return (
          requesterUserId &&
          (m.sender?.userId === requesterUserId || m.recipient?.userId === requesterUserId)
        );
      }
      return false;
    });
  };

  describe('1. Three-Participant Real-Time Privacy Isolation', () => {
    it('Vicky sends private message to Rahul: only Vicky and Rahul receive it, Aman does NOT receive it', async () => {
      const res = await processChatMessage(vicky.socketId, {
        message: {
          text: 'Hi Rahul, this is confidential.',
          isPrivate: true,
          recipientSocketId: rahul.socketId,
          recipientUserId: rahul.userId,
        },
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(res.message.type, 'private');
      assert.strictEqual(res.message.recipient.userId, rahul.userId);

      // Verify delivery list
      assert.ok(res.deliveredSockets.includes(vicky.socketId), 'Vicky (sender) should receive it');
      assert.ok(res.deliveredSockets.includes(rahul.socketId), 'Rahul (recipient) should receive it');
      assert.ok(!res.deliveredSockets.includes(aman.socketId), 'Aman must NEVER receive Vicky and Rahul private message');
    });

    it('Rahul replies privately to Vicky: only Rahul and Vicky receive it, Aman does NOT receive it', async () => {
      const res = await processChatMessage(rahul.socketId, {
        message: {
          text: 'Understood Vicky, keeping it between us.',
          isPrivate: true,
          recipientSocketId: vicky.socketId,
          recipientUserId: vicky.userId,
        },
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(res.message.type, 'private');
      assert.strictEqual(res.message.recipient.userId, vicky.userId);

      assert.ok(res.deliveredSockets.includes(rahul.socketId), 'Rahul (sender) receives it');
      assert.ok(res.deliveredSockets.includes(vicky.socketId), 'Vicky (recipient) receives it');
      assert.ok(!res.deliveredSockets.includes(aman.socketId), 'Aman must NEVER receive Rahul reply to Vicky');
    });

    it('Switch to Everyone: group messages are received by all three participants', async () => {
      const res = await processChatMessage(aman.socketId, {
        message: {
          text: 'Good morning everyone! Let us start the demo.',
          isPrivate: false,
        },
      });

      assert.strictEqual(res.success, true);
      assert.strictEqual(res.message.type, 'user');
      assert.strictEqual(res.message.recipient, null);

      assert.ok(res.deliveredSockets.includes(vicky.socketId), 'Vicky receives group message');
      assert.ok(res.deliveredSockets.includes(rahul.socketId), 'Rahul receives group message');
      assert.ok(res.deliveredSockets.includes(aman.socketId), 'Aman receives group message');
    });
  });

  describe('2. Chat History Security & Privacy Filter', () => {
    it('Aman requesting chat history receives ONLY Everyone messages and ZERO private messages between Vicky and Rahul', async () => {
      // Vicky -> Rahul (Private)
      await processChatMessage(vicky.socketId, {
        message: {
          text: 'Secret budget numbers: $50k',
          isPrivate: true,
          recipientSocketId: rahul.socketId,
          recipientUserId: rahul.userId,
        },
      });

      // Rahul -> Vicky (Private)
      await processChatMessage(rahul.socketId, {
        message: {
          text: 'Approved budget Vicky',
          isPrivate: true,
          recipientSocketId: vicky.socketId,
          recipientUserId: vicky.userId,
        },
      });

      // Aman -> Everyone (Public)
      await processChatMessage(aman.socketId, {
        message: {
          text: 'Welcome team!',
          isPrivate: false,
        },
      });

      // Query history for Aman
      const amanHistory = getChatHistoryForSocket(aman.socketId);
      assert.strictEqual(amanHistory.length, 1, 'Aman should only see 1 message');
      assert.strictEqual(amanHistory[0].text, 'Welcome team!');
      assert.ok(!amanHistory.some((m) => m.text.includes('budget')), 'Aman must NOT have access to private budget messages in history');

      // Query history for Vicky
      const vickyHistory = getChatHistoryForSocket(vicky.socketId);
      assert.strictEqual(vickyHistory.length, 3, 'Vicky should see 2 private messages + 1 group message');

      // Query history for Rahul
      const rahulHistory = getChatHistoryForSocket(rahul.socketId);
      assert.strictEqual(rahulHistory.length, 3, 'Rahul should see 2 private messages + 1 group message');
    });
  });

  describe('3. Validation & Edge Cases', () => {
    it('rejects sending private messages to a disconnected or non-existent recipient', async () => {
      const res = await processChatMessage(vicky.socketId, {
        message: {
          text: 'Are you there?',
          isPrivate: true,
          recipientSocketId: 'sock_ghost_999',
          recipientUserId: 'uid_ghost_999',
        },
      });

      assert.strictEqual(res.success, undefined);
      assert.strictEqual(res.error, 'Recipient is not currently in this meeting.');
    });

    it('rejects sending private messages to oneself', async () => {
      const res = await processChatMessage(vicky.socketId, {
        message: {
          text: 'Talking to myself',
          isPrivate: true,
          recipientSocketId: vicky.socketId,
          recipientUserId: vicky.userId,
        },
      });

      assert.strictEqual(res.success, undefined);
      assert.strictEqual(res.error, 'You cannot send private messages to yourself.');
    });
  });

  describe('4. Frontend Filter Logic & Message Separation', () => {
    it('separates Everyone messages from Private 1-on-1 conversations cleanly', () => {
      const allMessages = [
        {
          _id: 'm1',
          type: 'user',
          text: 'Public msg 1',
          sender: { userId: vicky.userId, name: vicky.name },
        },
        {
          _id: 'm2',
          type: 'private',
          isPrivate: true,
          text: 'Private to Rahul',
          sender: { userId: vicky.userId, name: vicky.name },
          recipient: { userId: rahul.userId, name: rahul.name },
        },
        {
          _id: 'm3',
          type: 'private',
          isPrivate: true,
          text: 'Private reply from Rahul',
          sender: { userId: rahul.userId, name: rahul.name },
          recipient: { userId: vicky.userId, name: vicky.name },
        },
        {
          _id: 'm4',
          type: 'private',
          isPrivate: true,
          text: 'Private between Vicky and Aman',
          sender: { userId: vicky.userId, name: vicky.name },
          recipient: { userId: aman.userId, name: aman.name },
        },
        {
          _id: 'm5',
          type: 'user',
          text: 'Public msg 2',
          sender: { userId: aman.userId, name: aman.name },
        },
      ];

      // Helper simulating InMeetingChatDrawer filter
      const filterMessagesForView = (currentView, myUid) => {
        return allMessages.filter((msg) => {
          if (!msg || msg.type === 'system') return false;
          const isPrivate = msg.type === 'private' || msg.isPrivate || Boolean(msg.recipient);

          if (currentView === 'everyone') {
            return !isPrivate;
          }

          if (!isPrivate) return false;

          const targetUid = currentView.userId;
          const iAmSender = msg.sender?.userId === myUid;
          const targetIsRecipient = msg.recipient?.userId === targetUid;
          const targetIsSender = msg.sender?.userId === targetUid;
          const iAmRecipient = msg.recipient?.userId === myUid;

          return (iAmSender && targetIsRecipient) || (targetIsSender && iAmRecipient);
        });
      };

      // 1. Vicky views Everyone:
      const everyoneView = filterMessagesForView('everyone', vicky.userId);
      assert.strictEqual(everyoneView.length, 2);
      assert.deepStrictEqual(everyoneView.map((m) => m._id), ['m1', 'm5']);

      // 2. Vicky views Rahul:
      const rahulView = filterMessagesForView(rahul, vicky.userId);
      assert.strictEqual(rahulView.length, 2);
      assert.deepStrictEqual(rahulView.map((m) => m._id), ['m2', 'm3']);

      // 3. Vicky views Aman:
      const amanView = filterMessagesForView(aman, vicky.userId);
      assert.strictEqual(amanView.length, 1);
      assert.deepStrictEqual(amanView.map((m) => m._id), ['m4']);

      // 4. Vicky views Priya (No prior chat):
      const priya = { userId: 'uid_priya', name: 'Priya Verma' };
      const priyaView = filterMessagesForView(priya, vicky.userId);
      assert.strictEqual(priyaView.length, 0, 'Priya conversation must be empty');
    });
  });
});


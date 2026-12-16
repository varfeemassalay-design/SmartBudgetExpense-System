import { db } from './firebase.config.js';
import {
    collection,
    doc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

export function addActivityToBatch(batch, userId, event) {
    const activityRef = doc(collection(db, 'activity'));
    batch.set(activityRef, {
        userId,
        action: event.action,
        entityType: event.entityType,
        entityId: event.entityId,
        title: String(event.title || '').slice(0, 120),
        createdAt: serverTimestamp()
    });
}
package com.highiq.service;

import com.highiq.entity.ManualPaymentOrder;

public record PaymentOrderSubmittedEvent(ManualPaymentOrder order) {
}

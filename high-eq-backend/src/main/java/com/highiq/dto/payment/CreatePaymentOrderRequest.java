package com.highiq.dto.payment;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class CreatePaymentOrderRequest {
    @NotBlank(message = "请选择会员套餐")
    private String tier;
    private String email;
}

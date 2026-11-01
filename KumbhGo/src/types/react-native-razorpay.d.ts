declare module 'react-native-razorpay' {
  export type RazorpayCheckoutOptions = {
    key: string;
    amount: string;
    currency: string;
    order_id: string;
    name?: string;
    description?: string;
    image?: string;
    prefill?: {
      email?: string;
      contact?: string;
      name?: string;
    };
    theme?: {color?: string};
  };

  export type RazorpayCheckoutResult = {
    razorpay_payment_id: string;
    razorpay_order_id: string;
    razorpay_signature: string;
  };

  export type RazorpayCheckoutError = {
    code: number | string;
    description: string;
  };

  const RazorpayCheckout: {
    open(
      options: RazorpayCheckoutOptions,
      successCallback?: (result: RazorpayCheckoutResult) => void,
      errorCallback?: (error: RazorpayCheckoutError) => void,
    ): Promise<RazorpayCheckoutResult>;
    onExternalWalletSelection(callback: (event: {external_wallet: string}) => void): void;
  };

  export default RazorpayCheckout;
}
